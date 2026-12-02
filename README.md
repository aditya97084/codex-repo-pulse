# Codex Repo Pulse

A small, inspectable CLI for two jobs that are usually mixed together:

1. **Repository hygiene:** check whether a project has the documentation, community processes, tests, and CI that maintainers need.
2. **Open-source impact evidence:** collect public GitHub activity and produce a dated evidence pack for maintainer-program applications.

It uses Node.js built-ins at runtime. There is no database, hosted dashboard, telemetry, or AI API requirement.

[![CI](https://github.com/aditya97084/codex-repo-pulse/actions/workflows/ci.yml/badge.svg)](https://github.com/aditya97084/codex-repo-pulse/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933.svg)](https://nodejs.org/)

## Why it exists

Small open-source projects often have no maintainer dashboard and no time to assemble evidence by hand. A repository can look active while lacking basic contribution processes. Conversely, a useful project can have a small audience and still be worth maintaining.

Repo Pulse keeps those questions separate. The hygiene score is based on visible repository files and checks. The impact report records GitHub activity, the observation window, the source, and the criteria that still need independent verification. It does not turn stars into a popularity verdict or claim that a project qualifies for a program.

## Requirements

- Node.js 20 or later
- npm
- GitHub access to the target public repository for the evidence command

## Run from source

\`\`\`bash
git clone https://github.com/aditya97084/codex-repo-pulse.git
cd codex-repo-pulse
npm ci
npm test
\`\`\`

## 1. Audit a local repository

\`\`\`bash
node dist/cli.js audit /path/to/project
\`\`\`

Write a Markdown and/or JSON report:

\`\`\`bash
node dist/cli.js audit /path/to/project --markdown repo-health.md --json repo-health.json
\`\`\`

The audit checks for a README, license, contribution guide, code of conduct, security policy, CI workflow, test files, build/test scripts, issue templates, pull-request template, and changelog.

The score is intentionally transparent: each check has a fixed weight and a specific remediation. It is a project-hygiene checklist, not a measure of correctness, security, adoption, or maintainer eligibility.

## 2. Generate an OSS impact evidence pack

\`\`\`bash
node dist/cli.js evidence aditya97084/codex-repo-pulse
\`\`\`

Or use a GitHub URL and choose an output directory:

\`\`\`bash
node dist/cli.js evidence https://github.com/aditya97084/codex-repo-pulse --out ./evidence
\`\`\`

The command writes:

- \`impact-report.md\` — a readable summary for maintainers and application preparation.
- \`impact-report.json\` — machine-readable evidence with timestamps, source URL, observation window, counts, and limitations.

The GitHub API is public and rate-limited. For a higher limit, set an optional token in the environment. Do not paste a token into an issue or commit it to the repository.

PowerShell:

\`\`\`powershell
$env:GITHUB_TOKEN = "your-read-only-token"
node dist/cli.js evidence owner/repository
\`\`\`

macOS / Linux:

\`\`\`bash
GITHUB_TOKEN=your-read-only-token node dist/cli.js evidence owner/repository
\`\`\`

The tool never sends repository content to an AI provider. It only requests repository metadata and merged pull-request search results from GitHub.

## Claude for Open Source evidence profile

The evidence command includes a snapshot of signals listed on Anthropic's [Claude for Open Source application page](https://claude.com/contact-sales/claude-for-oss). The page lists several different routes for applicants, including:

- Maintainers or library authors with 500+ dependent repositories, 100+ dependent packages, or 200,000+ combined monthly downloads.
- Core contributors listed as committers or maintainers on recognized projects.
- Contributors with 100+ pull requests merged into repositories they do not own in the previous 12 months.
- Community builders with 20+ unique external contributors whose pull requests merged in the previous 12 months.
- Maintainers of repositories with an OpenSSF criticality score of 0.4 or above.

Repo Pulse can measure repository-local merged PRs and a conservative count of external authors from public GitHub data. For a personal repository owner, it also queries merged pull requests authored outside repositories owned by that account. It cannot independently verify package downloads, dependent packages, foundation membership, or OpenSSF criticality. Those signals are marked for manual verification rather than guessed.

Program criteria and terms can change. Always re-check the official application page and terms when applying. A threshold observed by this tool is not an approval or eligibility guarantee.

More detail: [Claude for Open Source evidence notes](docs/claude-for-oss.md).

## Development

\`\`\`bash
npm ci
npm test
\`\`\`

Tests use Node.js's built-in test runner. The CI workflow runs the same command on pushes and pull requests.

## Design principles

- **Evidence before claims:** every report includes its collection time and observation window.
- **No fake metrics:** unavailable data stays unavailable.
- **Local-first:** reports are written to the directory you choose.
- **No runtime dependencies:** the CLI uses Node.js built-ins and the public GitHub REST API.
- **No hidden transmission:** repository files are not uploaded anywhere.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Bug reports, tests, documentation improvements, and thoughtful feature proposals are welcome.

## License

MIT. See [LICENSE](LICENSE).
