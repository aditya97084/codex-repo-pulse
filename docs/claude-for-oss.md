# Claude for Open Source: evidence notes

This document explains how Repo Pulse maps the public Anthropic application signals to evidence it can and cannot collect.

**Primary source:** https://claude.com/contact-sales/claude-for-oss  
**Last checked:** 2 December 2026

The application page currently lists these applicant profiles:

| Profile | Publicly listed signal | What Repo Pulse does |
|---|---|---|
| Maintainers and library authors | 500+ dependent repositories, 100+ dependent packages, or 200,000+ combined monthly downloads | Marks for manual verification. These signals require dependency-graph and registry evidence. |
| Core contributors | Listed committer or maintainer on a recognized foundation or language project | Marks for manual verification. A public repository API response cannot establish a person's role on a foundation project. |
| Active contributors | 100+ pull requests merged into repositories they do not own during the last 12 months | For a personal repository owner, searches merged PRs authored by that account while excluding repositories owned by that account. |
| Community builders | 20+ unique external contributors with merged pull requests in the last 12 months | Counts unique merged-PR authors on the selected repository, using GitHub author-association data as a conservative proxy. |
| Critical infrastructure | OpenSSF criticality score of 0.4 or above for a maintained repository | Marks for manual verification. |

## How to interpret statuses

- **Threshold observed:** the available GitHub evidence reached the numeric signal. It is not an eligibility decision.
- **Below listed threshold:** the complete API result available to the command was below the numeric signal for the selected account or repository.
- **Manual verification:** the signal needs information outside the supported GitHub API query, or the result was incomplete.

The GitHub Search API has a 1,000-result search window. When a repository exceeds that window, the external contributor count is treated as a lower bound. The report marks that sample as truncated.

## Preparing a credible application

Keep the evidence tied to its source:

1. Use a report generated close to the application date.
2. Save links to merged pull requests and the repository itself.
3. For package downloads, record the registry, package name, reporting period, and official analytics URL.
4. For dependency reach, use a source that identifies dependent repositories or packages and note its collection date.
5. For foundation roles, link to the official maintainer or committer roster.
6. For OpenSSF criticality, link to the current score and record when it was checked.
7. Explain the practical ecosystem gap, who relies on the project, and what maintenance work the subscription would support.

Do not round estimates upward or describe an unverified signal as qualifying evidence. Anthropic controls the application review and may change the program requirements or terms.
