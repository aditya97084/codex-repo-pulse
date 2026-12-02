# Security Policy

## Supported versions

Security fixes are made against the latest version on the default branch. There are no release guarantees yet.

## Reporting a vulnerability

Please do not publish exploitable vulnerabilities, access tokens, cookies, browser profiles, or private repository data in a public issue.

Use GitHub's **Report a vulnerability** feature for this repository when it is available. Include the affected version or commit, impact, reproduction steps, and any suggested mitigation. Avoid attaching real secrets or personal data.

## Data handling

Repo Pulse runs locally. The evidence command requests repository metadata and merged pull-request search results from GitHub's public API. An optional \`GITHUB_TOKEN\` is sent only to GitHub as an authorization header; it is not printed or written to reports.

Do not commit generated evidence files for private repositories or any output that contains information you do not intend to publish.
