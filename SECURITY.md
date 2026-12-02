# Security Policy

## Supported Versions

Security fixes are applied to the latest minor release on the `main` branch.

| Version | Supported |
| ------- | --------- |
| 1.1.x   | Yes       |
| < 1.1.0 | No        |

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

Instead, use [GitHub Private Vulnerability Reporting](https://github.com/aditya97084/codex-repo-pulse/security/advisories/new) on this repository, or email `adityaverma9708@gmail.com` with:

- A description of the vulnerability and its potential impact.
- Reproduction steps or a minimal proof of concept.
- Affected version(s) and environment details (Node.js version, OS).

You can expect an acknowledgment within 72 hours and a coordinated timeline for remediation once confirmed.

## Scope & Design Notes

`codex-repo-pulse` runs locally against your repository checkout without sending source code or git history to external servers:

- Git commands are invoked via `execFileSync('git', ...)` without shell interpolation.
- Secret scan findings redact matched values before writing output.
- Report files (HTML, Markdown, SARIF) escape untrusted filenames and repository metadata.
