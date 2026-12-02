# Contributing to `codex-repo-pulse`

Contributions of all kinds are welcome: bug reports, false-positive reports on secret or CI rules, new ecosystem manifest analyzers, documentation improvements, and pull requests.

## Local Setup

Requirements:
- Node.js `>= 20.0.0`
- Git

```bash
git clone https://github.com/aditya97084/codex-repo-pulse.git
cd codex-repo-pulse
npm install
npm run typecheck
npm run build
npm test
```

You can test your local build against this repository (or any local checkout):

```bash
node dist/cli.js audit .
node dist/cli.js hotspots .
```

## Project Layout

```text
src/
  analyzers/
    governance.ts      # License SPDX/OSI, README links, community files, CI & tests
    git-telemetry.ts   # Velocity, bus factor, burnout signals, file churn hotspots
    security.ts        # Secret scanner, tracked .env/artifacts, broken gitlinks
  reporters/
    terminal.ts        # ANSI terminal reports (NO_COLOR-aware)
    json.ts            # Versioned JSON schema
    markdown.ts        # Markdown tables for PRs & GitHub Job Summary
    html.ts            # Self-contained single-file HTML dashboard
    badge.ts           # Standalone SVG shield badge
    sarif.ts           # SARIF 2.1.0 for GitHub Code Scanning
  utils/               # Safe fs, shell-free git runner, ANSI/sparkline helpers
  config.ts            # .repopulse.json loader & starter generator
  scoring.ts           # 4-pillar scoring rubric & prioritized findings
  index.ts             # Public programmatic API
  cli.ts               # CLI entrypoint
tests/                 # Native node:test unit & integration tests
```

## Design Guidelines

- **Zero runtime dependencies**: keep `dependencies` empty in `package.json` and rely on Node.js built-ins (`node:fs`, `node:child_process`, `node:util`, etc.).
- **Safe process execution**: always invoke `git` through `execFileSync` with argument arrays—never interpolate paths into shell strings.
- **No static test secrets**: when testing secret detection rules, construct synthetic fixtures dynamically at runtime so secret-scanning push protection does not flag test files.
- **Conventional commits**: prefer `feat:`, `fix:`, `docs:`, `refactor:`, and `test:` prefixes.

## Pull Request Checklist

1. Run `npm run typecheck`, `npm run build`, and `npm test`.
2. Add or update unit tests in `tests/` for any new rule, reporter, or bug fix.
3. Verify the repository passes its own audit gate:
   ```bash
   node dist/cli.js audit . --min-score 80 --fail-on-secrets
   ```
4. Open a pull request against `main` with a clear explanation of the change.
