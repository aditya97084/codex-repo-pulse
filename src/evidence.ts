export const CLAUDE_OSS_PROGRAM_URL = "https://claude.com/contact-sales/claude-for-oss";

type GitHubOwner = {
  login: string;
  type: string;
};

type GitHubRepository = {
  full_name: string;
  html_url: string;
  description: string | null;
  owner: GitHubOwner;
  created_at: string;
  pushed_at: string | null;
  default_branch: string;
  language: string | null;
  stargazers_count: number;
  watchers_count: number;
  forks_count: number;
  open_issues_count: number;
  license: { spdx_id: string | null } | null;
};

type PullRequestSearchItem = {
  user?: { login?: string | null } | null;
  author_association?: string | null;
  html_url?: string;
};

type SearchResponse = {
  total_count: number;
  items: PullRequestSearchItem[];
};

type FetchLike = typeof fetch;

export interface ImpactReport {
  generatedAt: string;
  programSource: string;
  repository: {
    name: string;
    url: string;
    description: string | null;
    owner: string;
    defaultBranch: string;
    language: string | null;
    createdAt: string;
    lastPushedAt: string | null;
    stars: number;
    watchers: number;
    forks: number;
    openIssues: number;
    license: string | null;
  };
  observationWindow: {
    from: string;
    through: string;
    description: string;
  };
  activity: {
    mergedPullRequestsInRepository: number;
    externalMergedPullRequestsObserved: number;
    uniqueExternalContributors: number;
    authoredMergedPullRequestsOutsideOwnerRepos: number | null;
    externalContributorSampleTruncated: boolean;
  };
  programSignals: Array<{
    category: string;
    threshold: string;
    status: "threshold_met" | "below_threshold" | "manual_verification";
    observed: string;
    explanation: string;
  }>;
  limitations: string[];
}

const EXTERNAL_ASSOCIATIONS = new Set([
  "CONTRIBUTOR",
  "FIRST_TIME_CONTRIBUTOR",
  "FIRST_TIMER",
  "NONE",
]);

function normalizeRepositorySlug(value: string): string {
  const slug = value.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/\/+$/, "");
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(slug)) {
    throw new Error("Expected a GitHub repository in owner/name format or a github.com/owner/name URL.");
  }
  return slug;
}

function dateOneYearAgo(now: Date): string {
  const from = new Date(now.getTime());
  from.setUTCFullYear(from.getUTCFullYear() - 1);
  return from.toISOString().slice(0, 10);
}

async function requestJson<T>(url: string, token: string | undefined, fetchImpl: FetchLike): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "codex-repo-pulse",
  };
  if (token) headers.Authorization = "Bearer " + token;

  const response = await fetchImpl(url, { headers });
  if (!response.ok) {
    const remaining = response.headers.get("x-ratelimit-remaining");
    const reset = response.headers.get("x-ratelimit-reset");
    const rateHint = response.status === 403 && remaining === "0"
      ? " GitHub API rate limit reached" + (reset ? "; reset epoch: " + reset : "") + ". Set GITHUB_TOKEN and retry."
      : "";
    throw new Error("GitHub API request failed (" + response.status + "): " + response.statusText + "." + rateHint);
  }
  return await response.json() as T;
}

async function searchMergedPullRequests(
  query: string,
  token: string | undefined,
  fetchImpl: FetchLike,
): Promise<{ totalCount: number; items: PullRequestSearchItem[]; truncated: boolean }> {
  const firstUrl = new URL("https://api.github.com/search/issues");
  firstUrl.searchParams.set("q", query);
  firstUrl.searchParams.set("per_page", "100");
  firstUrl.searchParams.set("page", "1");

  const firstPage = await requestJson<SearchResponse>(firstUrl.toString(), token, fetchImpl);
  const items = [...firstPage.items];
  const pagesAvailable = Math.ceil(firstPage.total_count / 100);
  const pagesToFetch = Math.min(pagesAvailable, 10);

  for (let page = 2; page <= pagesToFetch; page += 1) {
    const pageUrl = new URL("https://api.github.com/search/issues");
    pageUrl.searchParams.set("q", query);
    pageUrl.searchParams.set("per_page", "100");
    pageUrl.searchParams.set("page", String(page));
    const nextPage = await requestJson<SearchResponse>(pageUrl.toString(), token, fetchImpl);
    items.push(...nextPage.items);
  }

  return {
    totalCount: firstPage.total_count,
    items,
    truncated: firstPage.total_count > 1000,
  };
}

export function summarizeExternalContributors(
  items: PullRequestSearchItem[],
  repositoryOwner: string,
): { externalMergedPullRequests: number; uniqueExternalContributors: number } {
  const externalItems = items.filter((item) => {
    const login = item.user?.login?.toLowerCase();
    const association = item.author_association?.toUpperCase() ?? "";
    return Boolean(login)
      && login !== repositoryOwner.toLowerCase()
      && EXTERNAL_ASSOCIATIONS.has(association);
  });

  const uniqueAuthors = new Set(
    externalItems.map((item) => item.user?.login?.toLowerCase()).filter(Boolean),
  );

  return {
    externalMergedPullRequests: externalItems.length,
    uniqueExternalContributors: uniqueAuthors.size,
  };
}

function signal(
  category: string,
  threshold: string,
  status: ImpactReport["programSignals"][number]["status"],
  observed: string,
  explanation: string,
): ImpactReport["programSignals"][number] {
  return { category, threshold, status, observed, explanation };
}

/**
 * Collect public GitHub evidence for the program signals that can be measured
 * from a repository. Other criteria remain explicit manual checks.
 */
export async function collectImpactEvidence(
  repositoryInput: string,
  options: { token?: string; now?: Date; fetchImpl?: FetchLike } = {},
): Promise<ImpactReport> {
  const slug = normalizeRepositorySlug(repositoryInput);
  const [owner, name] = slug.split("/");
  const token = options.token;
  const now = options.now ?? new Date();
  const fetchImpl = options.fetchImpl ?? fetch;
  const from = dateOneYearAgo(now);
  const through = now.toISOString().slice(0, 10);

  const repositoryUrl = "https://api.github.com/repos/" + owner + "/" + name;
  const repository = await requestJson<GitHubRepository>(repositoryUrl, token, fetchImpl);

  const repoQuery = "repo:" + slug + " is:pr is:merged merged:>=" + from;
  const repoActivity = await searchMergedPullRequests(repoQuery, token, fetchImpl);
  const contributorSummary = summarizeExternalContributors(repoActivity.items, repository.owner.login);

  let crossRepoAuthoredPRs: number | null = null;
  if (repository.owner.type === "User") {
    const authorQuery = "is:pr is:merged author:" + repository.owner.login
      + " merged:>=" + from + " -user:" + repository.owner.login;
    const authoredActivity = await searchMergedPullRequests(authorQuery, token, fetchImpl);
    crossRepoAuthoredPRs = authoredActivity.totalCount;
  }

  const communityStatus: ImpactReport["programSignals"][number]["status"] =
    contributorSummary.uniqueExternalContributors >= 20
      ? "threshold_met"
      : repoActivity.truncated
        ? "manual_verification"
        : "below_threshold";

  const activeStatus: ImpactReport["programSignals"][number]["status"] =
    crossRepoAuthoredPRs === null
      ? "manual_verification"
      : crossRepoAuthoredPRs >= 100
        ? "threshold_met"
        : "below_threshold";

  const programSignals = [
    signal(
      "Maintainers and library authors",
      "500+ dependent repositories OR 100+ dependent packages OR 200,000+ combined monthly downloads",
      "manual_verification",
      "Not measured by this GitHub-only report",
      "Dependency-graph and package-registry download evidence must be collected separately and supported with source links.",
    ),
    signal(
      "Core contributors",
      "Listed committer or maintainer on a recognized foundation or language project",
      "manual_verification",
      "Requires maintainer or foundation verification",
      "Confirm the project role from the foundation or project-maintainer roster.",
    ),
    signal(
      "Active contributors",
      "100+ pull requests merged into repositories the contributor does not own in the last 12 months",
      activeStatus,
      crossRepoAuthoredPRs === null ? "Not measured for this repository owner type" : String(crossRepoAuthoredPRs) + " merged PRs",
      crossRepoAuthoredPRs === null
        ? "This check needs a personal GitHub account identity; the repository owner is not a personal account."
        : "GitHub search was run for the repository owner's account while excluding repositories owned by that account. Review the returned activity before applying.",
    ),
    signal(
      "Community builders",
      "20+ unique external contributors with merged pull requests in the last 12 months",
      communityStatus,
      String(contributorSummary.uniqueExternalContributors) + " unique external contributors observed",
      repoActivity.truncated
        ? "GitHub Search API returned more than its 1,000-result searchable window; the observed contributor count is a lower bound."
        : "Counted distinct merged-PR authors whose GitHub author association is external; repository owner, members, and collaborators are excluded.",
    ),
    signal(
      "Critical infrastructure",
      "OpenSSF criticality score of 0.4 or above for a maintained repository",
      "manual_verification",
      "Not measured by this GitHub-only report",
      "Check the repository's current OpenSSF criticality score and retain the score page as evidence.",
    ),
  ];

  return {
    generatedAt: now.toISOString(),
    programSource: CLAUDE_OSS_PROGRAM_URL,
    repository: {
      name: repository.full_name,
      url: repository.html_url,
      description: repository.description,
      owner: repository.owner.login,
      defaultBranch: repository.default_branch,
      language: repository.language,
      createdAt: repository.created_at,
      lastPushedAt: repository.pushed_at,
      stars: repository.stargazers_count,
      watchers: repository.watchers_count,
      forks: repository.forks_count,
      openIssues: repository.open_issues_count,
      license: repository.license?.spdx_id ?? null,
    },
    observationWindow: {
      from,
      through,
      description: "Previous 12 months, based on GitHub merged-pull-request timestamps.",
    },
    activity: {
      mergedPullRequestsInRepository: repoActivity.totalCount,
      externalMergedPullRequestsObserved: contributorSummary.externalMergedPullRequests,
      uniqueExternalContributors: contributorSummary.uniqueExternalContributors,
      authoredMergedPullRequestsOutsideOwnerRepos: crossRepoAuthoredPRs,
      externalContributorSampleTruncated: repoActivity.truncated,
    },
    programSignals,
    limitations: [
      "This report is an evidence-gathering aid, not an eligibility decision or endorsement by Anthropic.",
      "GitHub public API data does not establish package downloads, dependent-package counts, foundation membership, or OpenSSF criticality.",
      "GitHub author-association labels are a conservative proxy for external contributors; review the underlying repository activity before using the count in an application.",
      "Program requirements can change. Re-check the official application page and terms on the day you apply.",
      "The report does not submit an application or contact Anthropic.",
    ],
  };
}

export function renderImpactMarkdown(report: ImpactReport): string {
  const statusLabel = (status: ImpactReport["programSignals"][number]["status"]): string => {
    if (status === "threshold_met") return "Threshold observed";
    if (status === "below_threshold") return "Below listed threshold";
    return "Manual verification needed";
  };

  const rows = report.programSignals.map((item) =>
    "| " + item.category + " | " + item.threshold + " | " + statusLabel(item.status)
      + " | " + item.observed + " | " + item.explanation + " |",
  );

  const repo = report.repository;
  const activity = report.activity;

  return [
    "# Open-source impact evidence",
    "",
    "- **Repository:** [" + repo.name + "](" + repo.url + ")",
    "- **Generated:** " + report.generatedAt,
    "- **Observation window:** " + report.observationWindow.from + " to " + report.observationWindow.through,
    "- **Program criteria source:** " + report.programSource,
    "",
    "## Repository profile",
    "",
    "| Signal | Observed value |",
    "|---|---:|",
    "| Stars | " + repo.stars + " |",
    "| Watchers | " + repo.watchers + " |",
    "| Forks | " + repo.forks + " |",
    "| Open issues / pull requests | " + repo.openIssues + " |",
    "| Primary language | " + (repo.language ?? "Not reported") + " |",
    "| License | " + (repo.license ?? "Not reported") + " |",
    "| Default branch | " + repo.defaultBranch + " |",
    "| Last pushed | " + (repo.lastPushedAt ?? "Not reported") + " |",
    "",
    "## Contribution activity",
    "",
    "| Metric | Observed value |",
    "|---|---:|",
    "| Merged PRs in this repository | " + activity.mergedPullRequestsInRepository + " |",
    "| External merged PRs observed | " + activity.externalMergedPullRequestsObserved + " |",
    "| Unique external contributors | " + activity.uniqueExternalContributors + " |",
    "| Owner's merged PRs outside owner-owned repositories | "
      + (activity.authoredMergedPullRequestsOutsideOwnerRepos === null ? "Not measured" : activity.authoredMergedPullRequestsOutsideOwnerRepos) + " |",
    "",
    "## Claude for Open Source signals",
    "",
    "| Applicant profile | Published signal | Assessment | Observed evidence | Notes |",
    "|---|---|---|---|---|",
    ...rows,
    "",
    "## Evidence limitations",
    "",
    ...report.limitations.map((item) => "- " + item),
    "",
    "## Suggested application preparation",
    "",
    "1. Keep this report with links to the public repository and relevant merged pull requests.",
    "2. Add registry download analytics or dependency-graph evidence where applicable; include the registry, period, and source URL.",
    "3. Verify contributor roles and OpenSSF criticality independently. Do not present unverified estimates as facts.",
    "4. Describe the concrete ecosystem problem the project solves, who depends on it, and how the requested subscription will support maintenance.",
    "",
  ].join("\n");
}
