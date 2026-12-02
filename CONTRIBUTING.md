# Contributing

Thanks for considering a contribution to Codex Repo Pulse. The project is intentionally small: prefer clear behaviour, useful tests, and limited dependencies over a large framework.

## Before opening an issue

Search existing issues first. For a bug report, include:

- Node.js version and operating system
- The command that was run
- Expected and actual behaviour
- A minimal reproduction that does not contain tokens, private repository data, or personal information

For a feature request, explain the maintainer problem it solves and how the result can be verified.

## Development setup

Requirements: Node.js 20+ and npm.

\`\`\`bash
git clone https://github.com/aditya97084/codex-repo-pulse.git
cd codex-repo-pulse
npm ci
npm test
\`\`\`

The test command compiles TypeScript and runs the Node.js built-in test runner.

## Pull requests

1. Create a focused branch from \`main\`.
2. Keep the change small enough to review.
3. Add or update tests for changed behaviour.
4. Run \`npm test\` locally.
5. Update documentation when a command, output, or limitation changes.
6. Open a pull request with context, implementation notes, and test results.

Do not add API tokens, browser profiles, cookies, private repository exports, generated reports containing private data, or other credentials to commits.

## Design expectations

- Keep the runtime dependency-free unless a dependency solves a concrete problem that cannot be handled well with Node.js built-ins.
- Keep network access explicit and limited to documented public GitHub API endpoints.
- Preserve source URLs, collection timestamps, and limitations for reported metrics.
- Never turn missing evidence into a positive eligibility claim.
- Use clear errors and non-zero exit codes when a command fails.
