# Changelog

All notable changes to `codex-repo-pulse` are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-12-02

### Added
- Zero-runtime-dependency TypeScript core (`Node.js >= 20`, ESM with full `.d.ts` declarations).
- Governance & OSS hygiene analyzer (`src/analyzers/governance.ts`): SPDX/OSI license recognition, README structure and broken local link detection, CI anti-pattern inspection (`|| true`, missing test steps, legacy action versions), test suite detection, and manifest metadata checks.
- Offline git telemetry analyzer (`src/analyzers/git-telemetry.ts`): 12-week commit velocity sparkline, 50%/80% bus factor, contributor share breakdown, file churn hotspots, conventional commit ratio, release tag cadence, and off-hours burnout signals.
- Static security & repository hygiene scanner (`src/analyzers/security.ts`): credential/token leak detection with inline `repo-pulse:ignore` and config allowlists, tracked `.env` files, broken submodule gitlinks, tracked build artifacts, and large tracked file checks.
- Weighted 4-pillar scoring engine (`src/scoring.ts`) with prioritized remediation findings and `.repopulse.json` configuration support.
- Six output renderers: ANSI terminal (`NO_COLOR`-aware), versioned JSON, Markdown, self-contained HTML dashboard, standalone SVG badge, and SARIF 2.1.0 for GitHub Code Scanning.
- Ergonomic CLI commands: `audit`, `score`, `hotspots`, `badge`, `impact`, and `init` with CI quality gate flags (`--min-score`, `--fail-on-secrets`).
- GitHub API OSS impact & Claude for Open Source evidence collector (`src/evidence.ts`, `docs/claude-for-oss.md`).
- Composite GitHub Action (`action.yml`) with Job Summary and SARIF output support.
- Native `node:test` unit and integration test suite (`tests/`) and Node 20/22 CI verification workflow.

### Removed
- Unrelated scratch scripts (`browser_bridge/`), broken unmapped gitlinks, and tracked build output (`dist/`).

## [1.0.0] - 2026-11-30

### Added
- Initial repository scaffold with basic file-existence checks.
