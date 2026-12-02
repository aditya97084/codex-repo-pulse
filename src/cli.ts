#!/usr/bin/env node

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { auditRepository, renderAuditMarkdown } from "./index.js";
import { collectImpactEvidence, renderImpactMarkdown } from "./evidence.js";

const HELP = [
  "Codex Repo Pulse",
  "",
  "Commands:",
  "  audit [directory] [--markdown <file>] [--json <file>]",
  "      Check visible open-source project hygiene in a local directory.",
  "",
  "  evidence <owner/repo|github-url> [--out <directory>]",
  "      Collect public GitHub activity and build an OSS impact evidence pack.",
  "",
  "Options:",
  "  -h, --help     Show this help",
  "",
  "Environment:",
  "  GITHUB_TOKEN   Optional token for higher GitHub API rate limits. Never pass tokens as CLI arguments.",
].join("\n");

function optionValue(args: string[], name: string, fallback: string): string {
  const index = args.indexOf(name);
  if (index < 0) return fallback;
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error("Expected a value after " + name + ".");
  }
  return value;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0];

  if (!command || command === "help" || command === "--help" || command === "-h") {
    console.log(HELP);
    return;
  }

  if (command === "audit") {
    const positional = args[1] && !args[1].startsWith("--") ? args[1] : process.cwd();
    const result = auditRepository(positional);
    console.log("Codex Repo Pulse | Repository hygiene");
    console.log("Score: " + result.score + "/100 (" + result.grade + ")");
    for (const check of result.checks) {
      console.log((check.passed ? "[PASS] " : "[TODO] ") + check.title + " (" + check.weight + " points)");
      if (!check.passed) console.log("       " + check.recommendation);
    }

    const markdownPath = optionValue(args, "--markdown", "");
    const jsonPath = optionValue(args, "--json", "");
    if (markdownPath) {
      writeFileSync(resolve(markdownPath), renderAuditMarkdown(result), "utf8");
      console.log("Markdown report: " + resolve(markdownPath));
    }
    if (jsonPath) {
      writeFileSync(resolve(jsonPath), JSON.stringify(result, null, 2) + "\n", "utf8");
      console.log("JSON report: " + resolve(jsonPath));
    }
    return;
  }

  if (command === "evidence") {
    const repository = args[1];
    if (!repository || repository.startsWith("--")) {
      throw new Error("Provide a repository as owner/name or a GitHub URL.");
    }

    const outputDirectory = resolve(optionValue(args, "--out", ".repo-pulse"));
    const report = await collectImpactEvidence(repository, {
      token: process.env.GITHUB_TOKEN,
    });
    mkdirSync(outputDirectory, { recursive: true });

    const markdownPath = resolve(outputDirectory, "impact-report.md");
    const jsonPath = resolve(outputDirectory, "impact-report.json");
    writeFileSync(markdownPath, renderImpactMarkdown(report), "utf8");
    writeFileSync(jsonPath, JSON.stringify(report, null, 2) + "\n", "utf8");

    console.log("OSS impact evidence collected for " + report.repository.name);
    console.log("Merged PRs in the observation window: " + report.activity.mergedPullRequestsInRepository);
    console.log("Unique external contributors observed: " + report.activity.uniqueExternalContributors);
    console.log("Markdown report: " + markdownPath);
    console.log("Machine-readable report: " + jsonPath);
    console.log("Manual verification is still required for signals not available through GitHub's public API.");
    return;
  }

  throw new Error("Unknown command: " + command + "\n\n" + HELP);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error("repo-pulse: " + message);
  process.exitCode = 1;
});
