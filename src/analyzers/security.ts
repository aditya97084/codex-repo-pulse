import * as fs from 'node:fs';
import * as path from 'node:path';
import type { LargeTrackedFile, RepoPulseConfig, SecretHit, SecurityHygieneReport } from '../types.js';
import { fileExists, readTextSafe, walkFilesDetailed } from '../utils/fs.js';
import { isInsideGitWorkTree, runGit } from '../utils/git.js';

interface SecretRule {
  id: string;
  label: string;
  pattern: RegExp;
}

const SECRET_RULES: SecretRule[] = [
  {
    id: 'SEC-AWS-KEY',
    label: 'AWS Access Key ID',
    pattern: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g,
  },
  {
    id: 'SEC-GH-TOKEN',
    label: 'GitHub Personal Access Token',
    pattern: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b/g,
  },
  {
    id: 'SEC-GH-PAT',
    label: 'GitHub Fine-Grained Token',
    pattern: /\bgithub_pat_[A-Za-z0-9_]{40,}\b/g,
  },
  {
    id: 'SEC-ANTHROPIC-KEY',
    label: 'Anthropic API Key',
    pattern: /\bsk-ant-[A-Za-z0-9_-]{24,}\b/g,
  },
  {
    id: 'SEC-OPENAI-KEY',
    label: 'OpenAI API Key',
    pattern: /\bsk-(proj-)?[A-Za-z0-9_-]{32,}\b/g,
  },
  {
    id: 'SEC-SLACK-TOKEN',
    label: 'Slack API Token',
    pattern: /\bxox[baprs]-[0-9]{10,13}-[0-9A-Za-z-]{16,}\b/g,
  },
  {
    id: 'SEC-PRIVATE-KEY',
    label: 'Private Key Material',
    pattern: /-----BEGIN (RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/g,
  },
];

const BUILD_ARTIFACT_PREFIXES = [
  'dist/',
  'build/',
  'node_modules/',
  '__pycache__/',
  '.venv/',
  'venv/',
  '.next/',
  'coverage/',
];

function redactSecret(match: string): string {
  if (match.startsWith('-----BEGIN')) {
    return `${match.slice(0, 28)}...`;
  }
  if (match.length <= 10) {
    return '***REDACTED***';
  }
  return `${match.slice(0, 6)}...${match.slice(-4)}`;
}

function getTrackedFiles(targetDir: string): string[] | null {
  if (!isInsideGitWorkTree(targetDir)) return null;
  const res = runGit(targetDir, ['ls-files', '-z']);
  if (!res.ok) return null;
  return res.stdout.split('\0').filter((f) => f.length > 0);
}

function detectBrokenGitlinks(targetDir: string): string[] {
  if (!isInsideGitWorkTree(targetDir)) return [];
  const stageRes = runGit(targetDir, ['ls-files', '--stage']);
  if (!stageRes.ok) return [];

  const gitlinks: string[] = [];
  for (const line of stageRes.stdout.split(/\r?\n/)) {
    // Gitlink mode in the index is 160000
    if (line.startsWith('160000 ')) {
      const tabIdx = line.indexOf('\t');
      if (tabIdx !== -1) {
        gitlinks.push(line.slice(tabIdx + 1).trim());
      }
    }
  }
  if (gitlinks.length === 0) return [];

  const gitmodulesText = readTextSafe(path.join(targetDir, '.gitmodules')) ?? '';
  return gitlinks.filter((linkPath) => !gitmodulesText.includes(`path = ${linkPath}`));
}

export function analyzeSecurityHygiene(
  targetDir: string,
  config: RepoPulseConfig,
): SecurityHygieneReport {
  const hasGitignore = fileExists(path.join(targetDir, '.gitignore'));
  const tracked = getTrackedFiles(targetDir);
  const brokenGitlinks = detectBrokenGitlinks(targetDir);

  const trackedEnvFiles: string[] = [];
  const trackedBuildArtifacts: string[] = [];
  const largeTrackedFiles: LargeTrackedFile[] = [];

  if (tracked) {
    for (const rel of tracked) {
      const base = path.basename(rel);
      if (
        (base === '.env' || base.startsWith('.env.')) &&
        !base.endsWith('.example') &&
        !base.endsWith('.sample') &&
        !base.endsWith('.template')
      ) {
        trackedEnvFiles.push(rel);
      }

      if (BUILD_ARTIFACT_PREFIXES.some((prefix) => rel.startsWith(prefix))) {
        trackedBuildArtifacts.push(rel);
      }

      try {
        const stat = fs.statSync(path.join(targetDir, rel));
        if (stat.isFile() && stat.size > config.maxTrackedFileBytes) {
          largeTrackedFiles.push({ file: rel, sizeBytes: stat.size });
        }
      } catch {
        // Ignore missing/unreadable files (e.g. gitlinks)
      }
    }
  }

  const ignoreSet = new Set(config.ignorePaths);
  const walkResult = walkFilesDetailed(targetDir, ignoreSet, config.maxScanFiles);
  let scanTruncated = walkResult.truncated;
  const candidateSet = new Set<string>(walkResult.files);
  for (const rel of tracked ?? []) {
    const segments = rel.split('/');
    if (!segments.some((seg) => ignoreSet.has(seg)) && !ignoreSet.has(rel)) {
      if (!candidateSet.has(rel)) {
        if (candidateSet.size >= config.maxScanFiles) {
          scanTruncated = true;
          break;
        }
        candidateSet.add(rel);
      }
    }
  }
  const candidateFiles = Array.from(candidateSet).sort();

  const allowMatchers = config.allowSecretPatterns.map((p) => {
    try {
      return new RegExp(p);
    } catch {
      return null;
    }
  });

  const secrets: SecretHit[] = [];
  let scannedFiles = 0;
  let skippedFiles = 0;

  for (const rel of candidateFiles) {
    const abs = path.join(targetDir, rel);
    const content = readTextSafe(abs);
    if (content === null) {
      skippedFiles += 1;
      continue;
    }
    scannedFiles += 1;

    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? '';
      // Skip explicit inline ignore directive
      if (line.includes('repo-pulse:ignore')) continue;

      for (const rule of SECRET_RULES) {
        rule.pattern.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = rule.pattern.exec(line)) !== null) {
          const hitText = match[0] ?? '';
          const allowed = allowMatchers.some((re) => re !== null && re.test(hitText));
          if (allowed) continue;

          secrets.push({
            ruleId: rule.id,
            label: rule.label,
            file: rel,
            line: i + 1,
            redactedMatch: redactSecret(hitText),
          });
        }
      }
    }
  }

  return {
    scannedFiles,
    skippedFiles,
    scanTruncated,
    maxScanFiles: config.maxScanFiles,
    secrets,
    trackedEnvFiles: trackedEnvFiles.sort(),
    trackedBuildArtifacts: trackedBuildArtifacts.sort(),
    brokenGitlinks: brokenGitlinks.sort(),
    largeTrackedFiles: largeTrackedFiles.sort((a, b) => b.sizeBytes - a.sizeBytes),
    hasGitignore,
  };
}
