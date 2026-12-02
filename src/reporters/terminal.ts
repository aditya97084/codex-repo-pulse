import type { AuditReport, Severity } from '../types.js';
import { createStyler, renderBar, renderSparkline, type Styler } from '../utils/ansi.js';

function colorScore(styler: Styler, score: number, text: string): string {
  if (score >= 85) return styler.green(text);
  if (score >= 65) return styler.yellow(text);
  return styler.red(text);
}

function formatSeverity(styler: Styler, severity: Severity): string {
  const tag = severity.toUpperCase().padEnd(8);
  switch (severity) {
    case 'critical':
      return styler.red(styler.bold(tag));
    case 'high':
      return styler.red(tag);
    case 'medium':
      return styler.yellow(tag);
    case 'low':
      return styler.cyan(tag);
    case 'info':
      return styler.dim(tag);
  }
}

export function renderTerminalReport(report: AuditReport, useColor = true): string {
  const s = createStyler(useColor);
  const lines: string[] = [];

  lines.push('');
  lines.push(
    `${s.bold(`repo-pulse`)} ${s.dim(`v${report.toolVersion}`)}  ${s.dim('•')}  ${s.cyan(report.repoName)}`,
  );
  lines.push(s.dim('─'.repeat(66)));

  const scoreHeader = `${report.summary.totalScore}/${report.summary.maxScore} (${report.summary.grade})`;
  lines.push(
    `  Overall Health   ${colorScore(s, report.summary.totalScore, s.bold(scoreHeader))}   ${renderBar(
      report.summary.totalScore,
      report.summary.maxScore,
      24,
    )}`,
  );
  lines.push('');

  for (const pillar of report.summary.pillars) {
    const label = pillar.label.padEnd(26);
    const pts = `${String(pillar.score).padStart(2)}/${String(pillar.maxScore).padEnd(2)}`;
    const bar = renderBar(pillar.score, pillar.maxScore, 18);
    lines.push(`  ${label} ${colorScore(s, pillar.percentage, pts)}  ${bar}  ${s.dim(`${pillar.percentage}%`)}`);
  }

  lines.push('');
  lines.push(s.bold('Repository Signals'));
  lines.push(s.dim('─'.repeat(66)));

  const licText = report.governance.license.present
    ? `${report.governance.license.spdxId ?? 'Custom'} (${report.governance.license.file})`
    : 'Missing';
  lines.push(
    `  License          ${report.governance.license.osiApproved ? s.green(licText) : s.yellow(licText)}`,
  );
  lines.push(
    `  Tests            ${
      report.governance.hasTestFiles
        ? s.green(`${report.governance.testFileCount} test file(s)`)
        : s.red('None detected')
    }`,
  );
  lines.push(
    `  CI Workflows     ${
      report.governance.ci.present
        ? s.green(report.governance.ci.workflowFiles.join(', '))
        : s.yellow('None configured')
    }`,
  );
  const scanMeta = `${report.security.scannedFiles} files scanned${
    report.security.skippedFiles > 0 ? `, ${report.security.skippedFiles} skipped` : ''
  }${report.security.scanTruncated ? `, TRUNCATED at ${report.security.maxScanFiles} file limit` : ''}`;
  lines.push(
    `  Security Scan    ${
      report.security.secrets.length === 0 && report.security.trackedEnvFiles.length === 0
        ? report.security.scanTruncated
          ? s.yellow(`Partial (${scanMeta})`)
          : s.green(`Clean (${scanMeta})`)
        : s.red(
            `${report.security.secrets.length} secret hit(s), ${report.security.trackedEnvFiles.length} tracked .env (${scanMeta})`,
          )
    }`,
  );

  if (report.git.isGitRepo) {
    lines.push('');
    lines.push(s.bold(`Git Telemetry (${report.git.windowDays}-day window)`));
    lines.push(s.dim('─'.repeat(66)));
    const spark = renderSparkline(report.git.weeklyVelocity.map((b) => b.commits));
    const commitWord = report.git.totalCommitsInWindow === 1 ? 'commit' : 'commits';
    lines.push(
      `  12-Week Pulse    ${s.cyan(spark)}  ${s.dim(`(${report.git.trend}, ${report.git.totalCommitsInWindow} ${commitWord})`)}`,
    );
    lines.push(
      `  Bus Factor       ${s.bold(String(report.git.busFactor50))} (50% commits)  ${s.dim('•')}  ${report.git.uniqueContributors} contributor(s)`,
    );
    lines.push(
      `  Commit Hygiene   ${Math.round(report.git.conventionalCommitRatio * 100)}% conventional  ${s.dim('•')}  Burnout risk: ${report.git.burnoutRisk}`,
    );
    if (report.git.latestTag) {
      lines.push(`  Releases         ${report.git.releaseTagCount} tag(s), latest ${s.cyan(report.git.latestTag)}`);
    }
  }

  if (report.git.hotspots.length > 0) {
    lines.push('');
    lines.push(s.bold('Top File Churn Hotspots'));
    lines.push(s.dim('─'.repeat(66)));
    for (const h of report.git.hotspots.slice(0, 5)) {
      const touches = `${h.touches}x`.padStart(4);
      const diff = s.dim(`(+${h.additions}/-${h.deletions})`);
      lines.push(`  ${s.yellow(touches)}  ${h.file}  ${diff}`);
    }
  }

  lines.push('');
  lines.push(s.bold(`Findings (${report.findings.length})`));
  lines.push(s.dim('─'.repeat(66)));

  if (report.findings.length === 0) {
    lines.push(`  ${s.green('No issues detected. Repository hygiene looks solid.')}`);
  } else {
    for (const f of report.findings) {
      const loc = f.file ? s.dim(` [${f.file}${f.line ? `:${f.line}` : ''}]`) : '';
      lines.push(`  ${formatSeverity(s, f.severity)} ${s.bold(f.title)}${loc}`);
      lines.push(`           ${f.message}`);
      lines.push(`           ${s.dim(`Fix: ${f.recommendation}`)}`);
    }
  }

  lines.push('');
  return lines.join('\n');
}

export function renderHotspotsTerminal(report: AuditReport, useColor = true): string {
  const s = createStyler(useColor);
  const lines: string[] = [];

  lines.push('');
  lines.push(`${s.bold('repo-pulse hotspots')}  ${s.dim('•')}  ${s.cyan(report.repoName)}`);
  lines.push(s.dim('─'.repeat(66)));

  if (!report.git.isGitRepo) {
    lines.push(`  ${s.yellow('Target directory is not a git repository.')}`);
    lines.push('');
    return lines.join('\n');
  }

  const spark = renderSparkline(report.git.weeklyVelocity.map((b) => b.commits));
  const commitWord = report.git.totalCommitsInWindow === 1 ? 'commit' : 'commits';
  lines.push(`  Window           Last ${report.git.windowDays} days (${report.git.totalCommitsInWindow} ${commitWord})`);
  lines.push(`  12-Week Velocity ${s.cyan(spark)}  ${s.dim(`(${report.git.trend})`)}`);
  lines.push(
    `  Bus Factor       ${s.bold(String(report.git.busFactor50))} (50% share) / ${report.git.busFactor80} (80% share)`,
  );
  lines.push(
    `  Off-Hours Ratio  ${Math.round(report.git.weekendCommitRatio * 100)}% weekend  ${s.dim('•')}  ${Math.round(
      report.git.lateNightCommitRatio * 100,
    )}% late-night  ${s.dim('•')}  Risk: ${report.git.burnoutRisk}`,
  );

  if (report.git.topContributors.length > 0) {
    lines.push('');
    lines.push(s.bold('Contributors'));
    lines.push(s.dim('─'.repeat(66)));
    for (const c of report.git.topContributors) {
      const name = c.name.slice(0, 28).padEnd(28);
      const unit = c.commits === 1 ? 'commit ' : 'commits';
      const commits = `${String(c.commits).padStart(4)} ${unit}`;
      const share = `${c.sharePercent.toFixed(1).padStart(5)}%`;
      lines.push(`  ${name}  ${commits}  ${s.dim(share)}`);
    }
  }

  lines.push('');
  lines.push(s.bold('File Churn Hotspots'));
  lines.push(s.dim('─'.repeat(66)));
  if (report.git.hotspots.length === 0) {
    lines.push(`  ${s.dim('No file modifications recorded in this window.')}`);
  } else {
    for (const h of report.git.hotspots) {
      const touches = `${h.touches}x`.padStart(4);
      const file = h.file.length > 42 ? `...${h.file.slice(-39)}` : h.file.padEnd(42);
      lines.push(`  ${s.yellow(touches)}  ${file}  ${s.green(`+${h.additions}`)} ${s.red(`-${h.deletions}`)}`);
    }
  }

  lines.push('');
  return lines.join('\n');
}
