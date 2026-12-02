import type {
  AuditSummary,
  Finding,
  GitTelemetryReport,
  GovernanceReport,
  LetterGrade,
  PillarScore,
  RepoPulseConfig,
  SecurityHygieneReport,
  Severity,
} from './types.js';

const SEVERITY_ORDER: Record<Severity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4,
};

export function scoreToGrade(score: number): LetterGrade {
  if (score >= 95) return 'A+';
  if (score >= 85) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 45) return 'D';
  return 'F';
}

export function evaluateAudit(
  governance: GovernanceReport,
  git: GitTelemetryReport,
  security: SecurityHygieneReport,
  config: RepoPulseConfig,
): { summary: AuditSummary; findings: Finding[] } {
  const disabled = new Set(config.disableRules);
  const findings: Finding[] = [];

  const pushFinding = (finding: Finding): void => {
    if (!disabled.has(finding.id)) {
      findings.push(finding);
    }
  };

  // =========================================================================
  // Pillar 1: Governance & Community (30 points)
  // =========================================================================
  let govScore = 0;

  if (governance.license.present && governance.license.osiApproved) {
    govScore += 8;
  } else if (governance.license.present) {
    govScore += 4;
    pushFinding({
      id: 'GOV-LICENSE-SPDX',
      pillar: 'governance',
      severity: 'medium',
      title: 'Unrecognized license text',
      message: `${governance.license.file ?? 'LICENSE'} could not be matched to a standard OSI-approved SPDX license.`,
      file: governance.license.file,
      recommendation: 'Use verbatim license text from spdx.org/licenses (e.g., MIT or Apache-2.0) so automated tooling detects it cleanly.',
    });
  } else {
    pushFinding({
      id: 'GOV-LICENSE-MISSING',
      pillar: 'governance',
      severity: 'high',
      title: 'Missing LICENSE file',
      message: 'No top-level LICENSE file was found. Without an explicit license, default copyright restricts reuse.',
      recommendation: 'Add an OSI-approved LICENSE file (e.g., MIT, Apache-2.0, or GPL-3.0) at the repository root.',
    });
  }

  if (governance.readme.present) {
    let readmePts = 3;
    if (governance.readme.wordCount >= 120) readmePts += 2;
    else {
      pushFinding({
        id: 'GOV-README-THIN',
        pillar: 'governance',
        severity: 'low',
        title: 'README is very brief',
        message: `README has only ${governance.readme.wordCount} words.`,
        file: governance.readme.file,
        recommendation: 'Document what the project solves, installation steps, and runnable usage examples.',
      });
    }
    if (governance.readme.hasInstallSection && governance.readme.hasUsageSection && governance.readme.hasCodeBlocks) {
      readmePts += 3;
    } else {
      pushFinding({
        id: 'GOV-README-SECTIONS',
        pillar: 'governance',
        severity: 'low',
        title: 'README missing practical onboarding sections',
        message: 'README is missing one or more of: installation heading, usage/examples heading, or fenced code blocks.',
        file: governance.readme.file,
        recommendation: 'Add clear Installation and Usage sections with copy-pasteable code blocks.',
      });
    }
    if (governance.readme.brokenLocalLinks.length > 0) {
      readmePts = Math.max(0, readmePts - 2);
      pushFinding({
        id: 'GOV-README-BROKEN-LINKS',
        pillar: 'governance',
        severity: 'medium',
        title: 'Broken local links in README',
        message: `Found ${governance.readme.brokenLocalLinks.length} broken relative link(s): ${governance.readme.brokenLocalLinks.slice(0, 4).join(', ')}.`,
        file: governance.readme.file,
        recommendation: 'Fix or remove broken relative file references in the README.',
      });
    }
    govScore += readmePts;
  } else {
    pushFinding({
      id: 'GOV-README-MISSING',
      pillar: 'governance',
      severity: 'high',
      title: 'Missing README.md',
      message: 'No README.md was found at the repository root.',
      recommendation: 'Add a README.md explaining the problem statement, installation, and examples.',
    });
  }

  if (governance.hasContributing) govScore += 4;
  else {
    pushFinding({
      id: 'GOV-CONTRIBUTING-MISSING',
      pillar: 'governance',
      severity: 'medium',
      title: 'Missing CONTRIBUTING.md',
      message: 'No contributor guide found.',
      recommendation: 'Add CONTRIBUTING.md explaining local setup, how to run tests, and PR expectations.',
    });
  }

  if (governance.hasSecurityPolicy) govScore += 3;
  else {
    pushFinding({
      id: 'GOV-SECURITY-MISSING',
      pillar: 'governance',
      severity: 'medium',
      title: 'Missing SECURITY.md',
      message: 'No vulnerability disclosure policy (SECURITY.md) found.',
      recommendation: 'Add SECURITY.md explaining how researchers should privately report vulnerabilities.',
    });
  }

  if (governance.hasCodeOfConduct) govScore += 2;
  else {
    pushFinding({
      id: 'GOV-COC-MISSING',
      pillar: 'governance',
      severity: 'low',
      title: 'Missing CODE_OF_CONDUCT.md',
      message: 'No Code of Conduct found.',
      recommendation: 'Adopt a standard Code of Conduct such as Contributor Covenant.',
    });
  }

  if (governance.hasIssueTemplates && governance.hasPrTemplate) govScore += 3;
  else if (governance.hasIssueTemplates || governance.hasPrTemplate) {
    govScore += 1;
    pushFinding({
      id: 'GOV-TEMPLATES-INCOMPLETE',
      pillar: 'governance',
      severity: 'low',
      title: 'Incomplete GitHub templates',
      message: 'Only one of issue templates or pull request template is configured.',
      recommendation: 'Add both .github/ISSUE_TEMPLATE/ and .github/PULL_REQUEST_TEMPLATE.md.',
    });
  } else {
    pushFinding({
      id: 'GOV-TEMPLATES-MISSING',
      pillar: 'governance',
      severity: 'low',
      title: 'No issue or PR templates',
      message: 'External contributors have no structured issue or PR templates.',
      recommendation: 'Add structured bug/feature issue forms and a PR template under .github/.',
    });
  }

  if (governance.hasChangelog) govScore += 2;
  else {
    pushFinding({
      id: 'GOV-CHANGELOG-MISSING',
      pillar: 'governance',
      severity: 'info',
      title: 'No CHANGELOG.md',
      message: 'No changelog file detected.',
      recommendation: 'Maintain a CHANGELOG.md (Keep a Changelog format) so users can track breaking changes.',
    });
  }

  govScore = Math.min(30, govScore);

  // =========================================================================
  // Pillar 2: Engineering & CI Quality (25 points)
  // =========================================================================
  let engScore = 0;

  if (governance.hasTestFiles && !governance.manifest.hasDummyTestScript) {
    engScore += 10;
  } else if (governance.hasTestFiles) {
    engScore += 6;
  } else {
    pushFinding({
      id: 'ENG-TESTS-MISSING',
      pillar: 'engineering',
      severity: 'high',
      title: 'No automated test files detected',
      message: 'Could not locate test files under tests/, __tests__/, or *.test.* / *.spec.* naming conventions.',
      recommendation: 'Add automated unit/integration tests and wire them into npm test / CI.',
    });
  }

  if (governance.manifest.hasDummyTestScript) {
    pushFinding({
      id: 'ENG-DUMMY-TEST-SCRIPT',
      pillar: 'engineering',
      severity: 'high',
      title: 'Placeholder test script in package.json',
      message: 'package.json has a missing or placeholder "no test specified" test script.',
      file: governance.manifest.file,
      recommendation: 'Replace the test script with a real test runner command that exits non-zero on failure.',
    });
  }

  if (governance.ci.present) {
    engScore += 5;
    if (governance.ci.hasTestStep) {
      engScore += 4;
    } else {
      pushFinding({
        id: 'ENG-CI-NO-TESTS',
        pillar: 'engineering',
        severity: 'medium',
        title: 'CI workflow does not run tests',
        message: `Inspected ${governance.ci.workflowFiles.join(', ')} but did not detect a test execution step.`,
        file: governance.ci.workflowFiles[0],
        recommendation: 'Run your full test suite in CI on every push and pull request.',
      });
    }

    if (governance.ci.swallowsErrors.length > 0) {
      engScore = Math.max(0, engScore - 3);
      pushFinding({
        id: 'ENG-CI-SWALLOWS-ERRORS',
        pillar: 'engineering',
        severity: 'high',
        title: 'CI workflow masks failures',
        message: `Found "|| true" or "continue-on-error: true" in: ${governance.ci.swallowsErrors.join(', ')}.`,
        file: governance.ci.swallowsErrors[0],
        recommendation: 'Remove error-masking commands so broken builds fail CI immediately.',
      });
    }

    if (governance.ci.outdatedActions.length > 0) {
      engScore = Math.max(0, engScore - 1);
      pushFinding({
        id: 'ENG-CI-OUTDATED-ACTIONS',
        pillar: 'engineering',
        severity: 'low',
        title: 'Outdated GitHub Actions major versions',
        message: `Detected legacy action versions: ${governance.ci.outdatedActions.slice(0, 3).join('; ')}.`,
        file: governance.ci.workflowFiles[0],
        recommendation: 'Upgrade actions/checkout and actions/setup-node to v4 or newer.',
      });
    }
  } else {
    pushFinding({
      id: 'ENG-CI-MISSING',
      pillar: 'engineering',
      severity: 'high',
      title: 'No CI/CD workflow configured',
      message: 'No GitHub Actions or other CI configuration was found.',
      recommendation: 'Add .github/workflows/ci.yml to build and test on every push and pull request.',
    });
  }

  if (governance.hasDependencyAutomation) {
    engScore += 3;
  } else {
    pushFinding({
      id: 'ENG-DEPENDABOT-MISSING',
      pillar: 'engineering',
      severity: 'low',
      title: 'No automated dependency updates',
      message: 'Neither Dependabot nor Renovate configuration was detected.',
      recommendation: 'Add .github/dependabot.yml to keep dependencies and GitHub Actions patched.',
    });
  }

  if (
    governance.manifest.ecosystem !== 'unknown' &&
    governance.manifest.hasDescription &&
    governance.manifest.hasRepository &&
    governance.manifest.hasLicenseField
  ) {
    engScore += 3;
  } else if (governance.manifest.ecosystem !== 'unknown') {
    engScore += 1;
    pushFinding({
      id: 'ENG-MANIFEST-METADATA',
      pillar: 'engineering',
      severity: 'low',
      title: 'Incomplete package manifest metadata',
      message: `${governance.manifest.file ?? 'Manifest'} is missing one or more of: description, repository, or license.`,
      file: governance.manifest.file,
      recommendation: 'Populate description, repository, homepage, and license fields in your manifest.',
    });
  } else {
    engScore += 2;
  }

  engScore = Math.max(0, Math.min(25, engScore));

  // =========================================================================
  // Pillar 3: Security & Repository Hygiene (25 points)
  // =========================================================================
  let secScore = 25;

  if (security.secrets.length > 0) {
    secScore -= Math.min(18, security.secrets.length * 10);
    for (const hit of security.secrets.slice(0, 10)) {
      pushFinding({
        id: hit.ruleId,
        pillar: 'security',
        severity: 'critical',
        title: `Potential ${hit.label} committed`,
        message: `Matched ${hit.redactedMatch} at ${hit.file}:${hit.line}.`,
        file: hit.file,
        line: hit.line,
        recommendation: 'Revoke/rotate the credential immediately, remove it from git history, and load secrets via environment variables.',
      });
    }
  }

  if (security.trackedEnvFiles.length > 0) {
    secScore -= 8;
    pushFinding({
      id: 'SEC-TRACKED-ENV',
      pillar: 'security',
      severity: 'critical',
      title: 'Environment file tracked in git',
      message: `Tracked .env file(s): ${security.trackedEnvFiles.join(', ')}.`,
      file: security.trackedEnvFiles[0],
      recommendation: 'Untrack .env files (git rm --cached), add them to .gitignore, and provide a sanitized .env.example instead.',
    });
  }

  if (security.brokenGitlinks.length > 0) {
    secScore -= 6;
    pushFinding({
      id: 'SEC-BROKEN-GITLINKS',
      pillar: 'security',
      severity: 'high',
      title: 'Broken submodule gitlinks in index',
      message: `Tracked gitlink(s) missing from .gitmodules: ${security.brokenGitlinks.join(', ')}.`,
      file: security.brokenGitlinks[0],
      recommendation: 'Remove stray nested git repo entries via "git rm --cached <path>" or register them properly in .gitmodules.',
    });
  }

  if (security.trackedBuildArtifacts.length > 0) {
    secScore -= 5;
    pushFinding({
      id: 'SEC-TRACKED-ARTIFACTS',
      pillar: 'security',
      severity: 'medium',
      title: 'Generated build artifacts tracked in git',
      message: `Found ${security.trackedBuildArtifacts.length} tracked build/dependency artifact(s), e.g. ${security.trackedBuildArtifacts.slice(0, 3).join(', ')}.`,
      file: security.trackedBuildArtifacts[0],
      recommendation: 'Remove generated files from git history/index and ensure dist/, build/, and node_modules/ stay in .gitignore.',
    });
  }

  if (security.largeTrackedFiles.length > 0) {
    secScore -= 3;
    const sample = security.largeTrackedFiles
      .slice(0, 3)
      .map((f) => `${f.file} (${(f.sizeBytes / 1048576).toFixed(2)} MiB)`)
      .join(', ');
    pushFinding({
      id: 'SEC-LARGE-FILES',
      pillar: 'security',
      severity: 'low',
      title: 'Large files tracked in git',
      message: `Found ${security.largeTrackedFiles.length} tracked file(s) exceeding ${(config.maxTrackedFileBytes / 1048576).toFixed(1)} MiB: ${sample}.`,
      file: security.largeTrackedFiles[0]?.file,
      recommendation: 'Move large binaries or datasets to Git LFS or release assets to keep clones fast.',
    });
  }

  if (security.scanTruncated) {
    pushFinding({
      id: 'SEC-SCAN-TRUNCATED',
      pillar: 'security',
      severity: 'medium',
      title: 'File scan truncated at limit',
      message: `Stopped enumerating files after reaching maxScanFiles (${security.maxScanFiles}); ${security.scannedFiles} text file(s) scanned and ${security.skippedFiles} binary/large/unreadable file(s) skipped. Results are partial.`,
      recommendation: 'Exclude generated/vendor directories via ignorePaths or raise maxScanFiles in .repopulse.json for a complete scan.',
    });
  }

  if (!security.hasGitignore) {
    secScore -= 4;
    pushFinding({
      id: 'SEC-GITIGNORE-MISSING',
      pillar: 'security',
      severity: 'medium',
      title: 'Missing .gitignore',
      message: 'No .gitignore file found at the repository root.',
      recommendation: 'Add a .gitignore tailored to your language/runtime to prevent committing secrets and build artifacts.',
    });
  }

  secScore = Math.max(0, Math.min(25, secScore));

  // =========================================================================
  // Pillar 4: Activity & Bus Factor (20 points)
  // =========================================================================
  let actScore = 0;

  if (!git.isGitRepo) {
    actScore = 10; // Neutral baseline when run outside a git repository
    pushFinding({
      id: 'ACT-NOT-GIT',
      pillar: 'activity',
      severity: 'info',
      title: 'Not a git repository',
      message: 'Git telemetry (velocity, bus factor, file churn) is unavailable because this directory is not a git work tree.',
      recommendation: 'Run repo-pulse inside a git checkout to enable history and maintainer sustainability analytics.',
    });
  } else {
    // Recency (up to 8 pts)
    if (git.daysSinceLastCommit !== null) {
      if (git.daysSinceLastCommit <= 30) actScore += 8;
      else if (git.daysSinceLastCommit <= 90) actScore += 6;
      else if (git.daysSinceLastCommit <= 180) actScore += 3;
      else {
        pushFinding({
          id: 'ACT-STALE-REPO',
          pillar: 'activity',
          severity: 'medium',
          title: 'Repository appears inactive',
          message: `Last commit was ${git.daysSinceLastCommit} days ago.`,
          recommendation: 'Ship maintenance updates, triage open issues, or mark the repo status clearly in README.',
        });
      }
    }

    // Commit depth in window (up to 5 pts)
    if (git.totalCommitsInWindow >= 10) actScore += 5;
    else if (git.totalCommitsInWindow >= 3) actScore += 4;
    else if (git.totalCommitsInWindow >= 1) actScore += 2;

    // Bus factor / contributor resilience (up to 4 pts)
    if (git.busFactor50 >= 3) actScore += 4;
    else if (git.busFactor50 === 2) actScore += 3;
    else if (git.busFactor50 === 1) {
      actScore += 2;
      if (git.totalCommitsInWindow >= 10) {
        pushFinding({
          id: 'ACT-BUS-FACTOR-ONE',
          pillar: 'activity',
          severity: 'info',
          title: 'Single-maintainer bus factor',
          message: 'Bus factor (50% threshold) is 1 contributor in the current analysis window.',
          recommendation: 'Document architecture, tag good-first-issues, and invite co-maintainers as adoption grows.',
        });
      }
    }

    // Commit hygiene & release discipline (up to 3 pts)
    if (git.conventionalCommitRatio >= 0.5) actScore += 2;
    else if (git.totalCommitsInWindow >= 5) {
      actScore += 1;
      pushFinding({
        id: 'ACT-COMMIT-CONVENTION',
        pillar: 'activity',
        severity: 'info',
        title: 'Low Conventional Commit adoption',
        message: `${Math.round(git.conventionalCommitRatio * 100)}% of recent commits follow Conventional Commits.`,
        recommendation: 'Adopt Conventional Commits (feat:, fix:, docs:) to automate changelogs and semantic releases.',
      });
    } else {
      actScore += 1;
    }

    if (git.releaseTagCount > 0) actScore += 1;

    if (git.burnoutRisk === 'elevated') {
      pushFinding({
        id: 'ACT-BURNOUT-SIGNAL',
        pillar: 'activity',
        severity: 'low',
        title: 'Elevated off-hours commit pattern',
        message: `${Math.round(git.weekendCommitRatio * 100)}% weekend commits and ${Math.round(git.lateNightCommitRatio * 100)}% late-night commits detected.`,
        recommendation: 'Watch maintainer workload, automate repetitive triage, and encourage sustainable release cadences.',
      });
    }
  }

  actScore = Math.max(0, Math.min(20, actScore));

  // Sort findings by severity, then pillar
  findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

  const pillars: PillarScore[] = [
    {
      name: 'governance',
      label: 'Governance & Community',
      score: govScore,
      maxScore: 30,
      percentage: Math.round((govScore / 30) * 100),
    },
    {
      name: 'engineering',
      label: 'Engineering & CI',
      score: engScore,
      maxScore: 25,
      percentage: Math.round((engScore / 25) * 100),
    },
    {
      name: 'security',
      label: 'Security & Hygiene',
      score: secScore,
      maxScore: 25,
      percentage: Math.round((secScore / 25) * 100),
    },
    {
      name: 'activity',
      label: 'Activity & Sustainability',
      score: actScore,
      maxScore: 20,
      percentage: Math.round((actScore / 20) * 100),
    },
  ];

  const totalScore = govScore + engScore + secScore + actScore;

  const findingCounts: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };
  for (const f of findings) {
    findingCounts[f.severity] += 1;
  }

  return {
    summary: {
      totalScore,
      maxScore: 100,
      grade: scoreToGrade(totalScore),
      pillars,
      findingCounts,
    },
    findings,
  };
}
