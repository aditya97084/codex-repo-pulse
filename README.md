# codex-repo-pulse

[![CI](https://github.com/aditya97084/codex-repo-pulse/actions/workflows/ci.yml/badge.svg)](https://github.com/aditya97084/codex-repo-pulse/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/node-%3E%3D20.0.0-brightgreen.svg)](package.json)

`codex-repo-pulse` (`repo-pulse`) is a **zero-runtime-dependency** CLI, TypeScript library, and GitHub Action for auditing open-source repository health, git sustainability telemetry, CI quality, and static security hygiene—completely offline.

## Why This Exists

Open-source maintainers and small teams often discover repository hygiene problems too late: a CI step silently masked with `|| true`, broken relative links in `README.md`, a `.env` file or `dist/` bundle tracked in git, a broken submodule gitlink, or a single-contributor bus factor hiding behind high commit churn.

Most analytics platforms require hosted SaaS accounts, API tokens, or heavy dashboards. `codex-repo-pulse` runs directly on a local git checkout or inside CI in under a second, with no runtime dependencies and no data leaving your machine.

## What It Checks

| Pillar | Weight | Signals Evaluated |
| :--- | ---: | :--- |
| **Governance & Community** | 30 | OSI-approved SPDX license detection, README depth/sections & broken local link check, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, GitHub issue/PR templates |
| **Engineering & CI** | 25 | Automated test files & dummy `package.json` test script detection, CI workflow test execution, error-masking anti-patterns (`\|\| true`, `continue-on-error`), legacy GitHub Action versions, Dependabot/Renovate, manifest metadata |
| **Security & Hygiene** | 25 | Static credential/token leak detection (AWS, GitHub, Anthropic, OpenAI, Slack, private keys) with inline ignore & allowlists, tracked `.env` files, broken submodule gitlinks, tracked build artifacts, large tracked files, `.gitignore` |
| **Activity & Sustainability** | 20 | Commit recency, 12-week commit velocity trend & sparkline, 50%/80% bus factor, file churn hotspots, Conventional Commit ratio, release tags, off-hours/weekend burnout risk signals |

## Installation

Requires **Node.js 20+**.

```bash
# Run from a local clone
git clone https://github.com/aditya97084/codex-repo-pulse.git
cd codex-repo-pulse
npm install
npm run build

# Run directly
node dist/cli.js audit .

# Or link the binary globally for local CLI usage
npm link
repo-pulse audit .
```

## Usage

### CLI Commands

```bash
# Full terminal audit (default command)
repo-pulse audit .

# Concise single-line score with a CI threshold gate (exits 1 if below 80)
repo-pulse score . --min-score 80

# Git sustainability view: 12-week velocity, bus factor, contributors, and file churn hotspots
repo-pulse hotspots . --window 180

# Generate a self-contained interactive HTML dashboard (zero external assets)
repo-pulse audit . --format html --output repo-pulse-report.html

# Export SARIF 2.1.0 for GitHub Code Scanning and fail on leaked secrets
repo-pulse audit . --format sarif --output pulse.sarif --fail-on-secrets

# Generate a Markdown scorecard (useful for PR comments or docs)
repo-pulse audit . --format markdown --output HEALTH.md

# Generate a standalone SVG health badge
repo-pulse badge . --output pulse.svg --label "repo health"

# Collect public GitHub API evidence for Claude for Open Source applications
# (set GITHUB_TOKEN in your environment to avoid rate limits)
GITHUB_TOKEN=... repo-pulse impact aditya97084/codex-repo-pulse --output impact-report.md

# Scaffold a starter .repopulse.json config
repo-pulse init .
```

See [docs/claude-for-oss.md](docs/claude-for-oss.md) for how `repo-pulse impact` maps public GitHub API signals and where manual verification is required.

### Example Terminal Output

```text
repo-pulse v1.1.0  •  codex-repo-pulse
──────────────────────────────────────────────────────────────────
  Overall Health   94/100 (A)   ███████████████████████░

  Governance & Community     30/30  ██████████████████  100%
  Engineering & CI           25/25  ██████████████████  100%
  Security & Hygiene         25/25  ██████████████████  100%
  Activity & Sustainability  14/20  █████████████░░░░░  70%

Repository Signals
──────────────────────────────────────────────────────────────────
  License          MIT (LICENSE)
  Tests            5 test file(s)
  CI Workflows     .github/workflows/ci.yml
  Security Scan    Clean (30 files scanned)

Git Telemetry (90-day window)
──────────────────────────────────────────────────────────────────
  12-Week Pulse    ▁▁▁▁▁▁▁▁▁▁▁█  (rising, 2 commits)
  Bus Factor       1 (50% commits)  •  1 contributor(s)
  Commit Hygiene   50% conventional  •  Burnout risk: low
```

### Configuration (`.repopulse.json`)

Create `.repopulse.json` in your repository root (or run `repo-pulse init`):

```json
{
  "windowDays": 90,
  "minScore": 80,
  "failOnSecrets": true,
  "maxTrackedFileBytes": 1048576,
  "maxScanFiles": 10000,
  "ignorePaths": ["fixtures", "testdata"],
  "allowSecretPatterns": [],
  "disableRules": []
}
```

Inline secret suppression is also supported on a specific line with `// repo-pulse:ignore`.

## GitHub Action Usage

Drop `codex-repo-pulse` into any GitHub Actions workflow to enforce health gates, publish a Markdown scorecard to the Job Summary, and upload SARIF alerts to GitHub Code Scanning:

```yaml
name: Repo Health

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read
  security-events: write

jobs:
  pulse:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Run Repo Pulse
        uses: aditya97084/codex-repo-pulse@main
        with:
          min-score: '80'
          fail-on-secrets: 'true'
          sarif-file: 'pulse.sarif'

      - name: Upload SARIF to GitHub Code Scanning
        if: always()
        uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: pulse.sarif
```

## Programmatic API

`codex-repo-pulse` exports full TypeScript types and all analyzers/reporters:

```ts
import { auditRepository, formatReport, renderSvgBadge } from 'codex-repo-pulse';

const report = auditRepository(process.cwd(), { windowDays: 90 });

console.log(report.summary.totalScore, report.summary.grade);
console.log(report.git.busFactor50, report.git.hotspots);

const markdown = formatReport(report, 'markdown');
const sarif = formatReport(report, 'sarif');
const svgBadge = renderSvgBadge(report);
```

## Roadmap

- Optional GitHub REST enrichment (`--github`) for issue response latency and PR merge time metrics.
- Additional ecosystem manifest checks (Java Maven/Gradle, Ruby Gemspec, PHP Composer).
- Historical trend comparison (`repo-pulse diff <baseline.json>`) to flag regressions in pull requests.
- Custom rule plugin interface for organization-specific governance policies.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, architecture notes, and pull request guidelines. Please review our [Code of Conduct](CODE_OF_CONDUCT.md) and [Security Policy](SECURITY.md).

## License

MIT — see [LICENSE](LICENSE) for details.
