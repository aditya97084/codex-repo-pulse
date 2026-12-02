#!/usr/bin/env node

import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseArgs } from 'node:util';
import {
  auditRepository,
  collectImpactEvidence,
  createStarterConfig,
  formatReport,
  loadConfig,
  renderHotspotsTerminal,
  renderImpactMarkdown,
  renderSvgBadge,
  TOOL_VERSION,
} from './index.js';
import type { OutputFormat } from './types.js';
import { createStyler, shouldUseColor } from './utils/ansi.js';

const VALID_FORMATS = new Set<OutputFormat>(['terminal', 'json', 'markdown', 'html', 'sarif']);

function printHelp(): void {
  const help = `
repo-pulse v${TOOL_VERSION} — Open-source repository health, git telemetry & OSS impact auditor

Usage:
  repo-pulse <command> [target] [options]

Commands:
  audit [path]          Run full governance, CI, security, and git telemetry audit (default)
  score [path]          Print concise health score summary (ideal for CI gates)
  hotspots [path]       Show bus factor, 12-week commit velocity, and file churn hotspots
  badge [path]          Generate a standalone SVG health badge
  impact <owner/repo>   Collect GitHub API OSS impact & Claude for Open Source evidence
  init [path]           Create a starter .repopulse.json configuration file

Options:
  -f, --format <fmt>     Output format: terminal | json | markdown | html | sarif (default: terminal)
  -o, --output <file>    Write output to file instead of stdout
  -w, --window <days>    Git telemetry lookback window in days (default: 90)
      --min-score <n>    Exit with code 1 if score is below <n> (0-100)
      --fail-on-secrets  Exit with code 1 if any secrets or tracked .env files are found
      --report-only      Generate report without enforcing --min-score or --fail-on-secrets gates
  -c, --config <file>    Path to a custom .repopulse.json file
      --label <text>     Custom left-side label for SVG badge (default: "repo pulse")
      --no-color         Disable ANSI color codes
  -v, --version          Show version number
  -h, --help             Show this help text

Environment:
  GITHUB_TOKEN           Optional GitHub token for "impact" (preferred over CLI flags for security)
  NO_COLOR               Disable ANSI color codes when set

Examples:
  repo-pulse audit .
  repo-pulse audit . --format html --output repo-pulse-report.html
  repo-pulse audit . --format sarif --output pulse.sarif --fail-on-secrets
  repo-pulse score . --min-score 80
  repo-pulse hotspots . --window 180
  repo-pulse badge . --output pulse.svg
  GITHUB_TOKEN=... repo-pulse impact aditya97084/codex-repo-pulse --output docs/impact-report.md
`.trimStart();

  process.stdout.write(help);
}

function writeOutput(content: string, outputPath?: string): void {
  if (!outputPath) {
    process.stdout.write(content);
    return;
  }
  const resolved = path.resolve(outputPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, content, 'utf8');
}

export async function runCli(argv: string[]): Promise<number> {
  if (argv.some((arg) => arg === '--token' || arg.startsWith('--token='))) {
    process.stderr.write(
      'Error: Passing credentials via --token exposes secrets in process listings and shell history. Set the GITHUB_TOKEN environment variable instead.\n',
    );
    return 2;
  }

  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        format: { type: 'string', short: 'f' },
        output: { type: 'string', short: 'o' },
        window: { type: 'string', short: 'w' },
        'min-score': { type: 'string' },
        'fail-on-secrets': { type: 'boolean', default: false },
        'report-only': { type: 'boolean', default: false },
        config: { type: 'string', short: 'c' },
        label: { type: 'string' },
        'no-color': { type: 'boolean', default: false },
        version: { type: 'boolean', short: 'v', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Error: ${msg}\nRun "repo-pulse --help" for usage.\n`);
    return 2;
  }

  const values = parsed.values;
  if (values.help) {
    printHelp();
    return 0;
  }
  if (values.version) {
    process.stdout.write(`${TOOL_VERSION}\n`);
    return 0;
  }

  const positionals = parsed.positionals;
  const knownCommands = new Set(['audit', 'score', 'hotspots', 'badge', 'impact', 'init']);

  let command = 'audit';
  let targetArg = '.';

  if (positionals.length >= 1) {
    const first = positionals[0] ?? '';
    if (knownCommands.has(first)) {
      command = first;
      targetArg = positionals[1] ?? (command === 'impact' ? '' : '.');
    } else {
      targetArg = first;
    }
  }

  const outputPath = typeof values.output === 'string' ? values.output : undefined;

  if (command === 'impact') {
    if (!targetArg) {
      process.stderr.write('Error: "impact" requires a GitHub repository in owner/repo format.\n');
      return 2;
    }
    const impactFormat = typeof values.format === 'string' ? values.format : 'markdown';
    if (impactFormat !== 'markdown' && impactFormat !== 'json') {
      process.stderr.write('Error: "impact" supports --format markdown or json.\n');
      return 2;
    }
    const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || undefined;
    try {
      const impactReport = await collectImpactEvidence(targetArg, { token });
      const rendered =
        impactFormat === 'json'
          ? JSON.stringify(impactReport, null, 2) + '\n'
          : renderImpactMarkdown(impactReport);
      writeOutput(rendered, outputPath);
      if (outputPath) {
        process.stderr.write(`Wrote impact report to ${path.resolve(outputPath)}\n`);
      }
      return 0;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      process.stderr.write(`Error: ${msg}\n`);
      return 1;
    }
  }

  const targetDir = path.resolve(targetArg);
  const useColor = shouldUseColor(Boolean(values['no-color']));
  const styler = createStyler(useColor);

  if (command === 'init') {
    const configFile = path.join(targetDir, '.repopulse.json');
    if (fs.existsSync(configFile)) {
      process.stderr.write(`Config already exists at ${configFile}\n`);
      return 1;
    }
    fs.writeFileSync(configFile, createStarterConfig(), 'utf8');
    process.stdout.write(`Created ${configFile}\n`);
    return 0;
  }

  const windowRaw = typeof values.window === 'string' ? Number.parseInt(values.window, 10) : undefined;
  if (windowRaw !== undefined && (!Number.isFinite(windowRaw) || windowRaw < 7)) {
    process.stderr.write('Error: --window must be an integer >= 7.\n');
    return 2;
  }

  const minScoreRaw =
    typeof values['min-score'] === 'string' ? Number.parseInt(values['min-score'], 10) : undefined;
  if (minScoreRaw !== undefined && (!Number.isFinite(minScoreRaw) || minScoreRaw < 0 || minScoreRaw > 100)) {
    process.stderr.write('Error: --min-score must be an integer between 0 and 100.\n');
    return 2;
  }

  const formatArg = (typeof values.format === 'string' ? values.format : 'terminal') as OutputFormat;
  if (!VALID_FORMATS.has(formatArg)) {
    process.stderr.write(
      `Error: Invalid --format "${formatArg}". Expected one of: terminal, json, markdown, html, sarif.\n`,
    );
    return 2;
  }

  const configPath = typeof values.config === 'string' ? values.config : undefined;

  let config;
  let report;
  try {
    config = loadConfig(targetDir, configPath);
    report = auditRepository(targetDir, {
      windowDays: windowRaw,
      configPath,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Error: ${msg}\n`);
    return 2;
  }

  const reportOnly = Boolean(values['report-only']);
  const effectiveMinScore = minScoreRaw ?? config.minScore;
  const effectiveFailOnSecrets = Boolean(values['fail-on-secrets']) || config.failOnSecrets;

  if (command === 'badge') {
    const label = typeof values.label === 'string' && values.label.trim() ? values.label.trim() : 'repo pulse';
    const svg = renderSvgBadge(report, label);
    writeOutput(svg, outputPath);
    if (outputPath) {
      process.stderr.write(`Wrote SVG badge to ${path.resolve(outputPath)}\n`);
    }
    return 0;
  }

  if (command === 'hotspots') {
    const content =
      formatArg === 'json'
        ? JSON.stringify(
            {
              repoName: report.repoName,
              windowDays: report.git.windowDays,
              busFactor50: report.git.busFactor50,
              busFactor80: report.git.busFactor80,
              trend: report.git.trend,
              weeklyVelocity: report.git.weeklyVelocity,
              topContributors: report.git.topContributors,
              hotspots: report.git.hotspots,
            },
            null,
            2,
          ) + '\n'
        : renderHotspotsTerminal(report, useColor);
    writeOutput(content, outputPath);
    return 0;
  }

  if (command === 'score') {
    if (formatArg === 'json') {
      writeOutput(
        JSON.stringify({ repoName: report.repoName, summary: report.summary }, null, 2) + '\n',
        outputPath,
      );
    } else {
      const parts = report.summary.pillars.map((p) => `${p.name}=${p.score}/${p.maxScore}`).join('  ');
      const line = `${styler.bold(report.repoName)}: ${report.summary.totalScore}/100 (${report.summary.grade})  [${parts}]\n`;
      writeOutput(line, outputPath);
    }
  } else {
    const rendered = formatReport(report, formatArg, { useColor: useColor && !outputPath });
    writeOutput(rendered, outputPath);
    if (outputPath) {
      process.stderr.write(`Wrote ${formatArg} report to ${path.resolve(outputPath)}\n`);
    }
  }

  if (reportOnly) {
    return 0;
  }

  let failed = false;
  if (effectiveMinScore > 0 && report.summary.totalScore < effectiveMinScore) {
    process.stderr.write(
      `Quality gate failed: score ${report.summary.totalScore} is below --min-score ${effectiveMinScore}.\n`,
    );
    failed = true;
  }
  if (
    effectiveFailOnSecrets &&
    (report.security.secrets.length > 0 || report.security.trackedEnvFiles.length > 0)
  ) {
    process.stderr.write(
      `Security gate failed: detected ${report.security.secrets.length} secret hit(s) and ${report.security.trackedEnvFiles.length} tracked .env file(s).\n`,
    );
    failed = true;
  }

  return failed ? 1 : 0;
}

const isMain =
  process.argv[1] !== undefined &&
  (path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname) ||
    fs.realpathSync(process.argv[1]) === fs.realpathSync(new URL(import.meta.url).pathname));

if (isMain) {
  runCli(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (err) => {
      process.stderr.write(`Fatal error: ${err instanceof Error ? err.message : String(err)}\n`);
      process.exitCode = 1;
    },
  );
}
