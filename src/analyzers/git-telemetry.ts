import type {
  ActivityTrend,
  ContributorStat,
  FileHotspot,
  GitTelemetryReport,
  WeeklyBucket,
} from '../types.js';
import { isInsideGitWorkTree, runGit } from '../utils/git.js';

interface ParsedCommit {
  hash: string;
  authorName: string;
  authorEmail: string;
  timestampMs: number;
  localHour: number;
  localDayOfWeek: number; // 0 = Sun, 6 = Sat
  subject: string;
}

const CONVENTIONAL_COMMIT_RE =
  /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([a-zA-Z0-9._/-]+\))?!?: .+/;

function parseLocalTimeFromIso(iso: string): { hour: number; dayOfWeek: number; timestampMs: number } {
  const timestampMs = Date.parse(iso);
  // Extract local wall clock date & hour from ISO string like "2026-11-30T23:15:00+05:30"
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/);
  if (!match) {
    const d = new Date(Number.isNaN(timestampMs) ? Date.now() : timestampMs);
    return { hour: d.getUTCHours(), dayOfWeek: d.getUTCDay(), timestampMs: d.getTime() };
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  // Date.UTC gives exact day-of-week for the author's local calendar date
  const localCal = new Date(Date.UTC(year, month, day));
  return {
    hour,
    dayOfWeek: localCal.getUTCDay(),
    timestampMs: Number.isNaN(timestampMs) ? localCal.getTime() : timestampMs,
  };
}

function calculateBusFactor(sortedCounts: number[], total: number, threshold: number): number {
  if (total === 0 || sortedCounts.length === 0) return 0;
  let running = 0;
  let count = 0;
  for (const c of sortedCounts) {
    running += c;
    count += 1;
    if (running / total >= threshold) {
      return count;
    }
  }
  return count;
}

function buildWeeklyVelocity(commits: ParsedCommit[], now: Date, weeks = 12): WeeklyBucket[] {
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const endMs = now.getTime();
  const buckets: WeeklyBucket[] = [];

  for (let i = weeks - 1; i >= 0; i--) {
    const startMs = endMs - (i + 1) * weekMs;
    const finishMs = endMs - i * weekMs;
    const count = commits.filter((c) => c.timestampMs > startMs && c.timestampMs <= finishMs).length;
    buckets.push({
      weekStart: new Date(startMs).toISOString().slice(0, 10),
      commits: count,
    });
  }
  return buckets;
}

function computeTrend(weekly: WeeklyBucket[], daysSinceLastCommit: number | null): ActivityTrend {
  if (daysSinceLastCommit === null) return 'unavailable';
  if (daysSinceLastCommit > 90) return 'dormant';
  if (weekly.length < 6) return 'steady';

  const recent = weekly.slice(-4).reduce((sum, b) => sum + b.commits, 0);
  const prior = weekly.slice(-8, -4).reduce((sum, b) => sum + b.commits, 0);

  if (recent === 0 && prior === 0) return 'dormant';
  if (prior === 0 && recent > 0) return 'rising';
  const ratio = recent / Math.max(1, prior);
  if (ratio >= 1.25) return 'rising';
  if (ratio <= 0.65) return 'cooling';
  return 'steady';
}

function parseHotspots(targetDir: string, sinceIso: string): FileHotspot[] {
  const res = runGit(targetDir, [
    'log',
    `--since=${sinceIso}`,
    '--no-merges',
    '--numstat',
    '--pretty=format:',
  ]);
  if (!res.ok) return [];

  const stats = new Map<string, FileHotspot>();
  for (const rawLine of res.stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split('\t');
    if (parts.length < 3) continue;
    const addRaw = parts[0] ?? '0';
    const delRaw = parts[1] ?? '0';
    const file = parts.slice(2).join('\t');
    if (!file) continue;

    const additions = addRaw === '-' ? 0 : Number.parseInt(addRaw, 10) || 0;
    const deletions = delRaw === '-' ? 0 : Number.parseInt(delRaw, 10) || 0;

    const existing = stats.get(file);
    if (existing) {
      existing.touches += 1;
      existing.additions += additions;
      existing.deletions += deletions;
    } else {
      stats.set(file, { file, touches: 1, additions, deletions });
    }
  }

  return Array.from(stats.values())
    .sort((a, b) => b.touches - a.touches || b.additions + b.deletions - (a.additions + a.deletions))
    .slice(0, 10);
}

export function analyzeGitTelemetry(
  targetDir: string,
  windowDays = 90,
  now = new Date(),
): GitTelemetryReport {
  if (!isInsideGitWorkTree(targetDir)) {
    return {
      isGitRepo: false,
      windowDays,
      totalCommitsInWindow: 0,
      totalCommitsAllTime: 0,
      daysSinceLastCommit: null,
      lastCommitIso: null,
      uniqueContributors: 0,
      busFactor50: 0,
      busFactor80: 0,
      topContributors: [],
      weeklyVelocity: [],
      trend: 'unavailable',
      weekendCommitRatio: 0,
      lateNightCommitRatio: 0,
      burnoutRisk: 'unavailable',
      conventionalCommitRatio: 0,
      releaseTagCount: 0,
      latestTag: null,
      hotspots: [],
    };
  }

  const branchRes = runGit(targetDir, ['rev-parse', '--abbrev-ref', 'HEAD']);
  const defaultBranch = branchRes.ok ? branchRes.stdout.trim() : undefined;

  const countRes = runGit(targetDir, ['rev-list', '--count', 'HEAD']);
  const totalCommitsAllTime = countRes.ok ? Number.parseInt(countRes.stdout.trim(), 10) || 0 : 0;

  if (totalCommitsAllTime === 0) {
    return {
      isGitRepo: true,
      windowDays,
      defaultBranch,
      totalCommitsInWindow: 0,
      totalCommitsAllTime: 0,
      daysSinceLastCommit: null,
      lastCommitIso: null,
      uniqueContributors: 0,
      busFactor50: 0,
      busFactor80: 0,
      topContributors: [],
      weeklyVelocity: buildWeeklyVelocity([], now),
      trend: 'dormant',
      weekendCommitRatio: 0,
      lateNightCommitRatio: 0,
      burnoutRisk: 'low',
      conventionalCommitRatio: 0,
      releaseTagCount: 0,
      latestTag: null,
      hotspots: [],
    };
  }

  const lastCommitRes = runGit(targetDir, ['log', '-1', '--format=%aI']);
  const lastCommitIso = lastCommitRes.ok ? lastCommitRes.stdout.trim() || null : null;
  const daysSinceLastCommit =
    lastCommitIso !== null
      ? Math.max(0, Math.floor((now.getTime() - Date.parse(lastCommitIso)) / (24 * 60 * 60 * 1000)))
      : null;

  const windowStartMs = now.getTime() - windowDays * 24 * 60 * 60 * 1000;
  const sinceIso = new Date(windowStartMs).toISOString();

  // Pull at least 84 days (12 weeks) for the velocity chart, or windowDays if larger.
  const queryDays = Math.max(windowDays, 84);
  const querySinceIso = new Date(now.getTime() - queryDays * 24 * 60 * 60 * 1000).toISOString();

  const sep = '\x1f';
  const logRes = runGit(targetDir, [
    'log',
    `--since=${querySinceIso}`,
    `--format=%H${sep}%aN${sep}%aE${sep}%aI${sep}%s`,
  ]);

  const parsedAll: ParsedCommit[] = [];
  if (logRes.ok) {
    for (const line of logRes.stdout.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const parts = line.split(sep);
      if (parts.length < 5) continue;
      const hash = parts[0] ?? '';
      const authorName = parts[1] ?? 'Unknown';
      const authorEmail = (parts[2] ?? '').toLowerCase();
      const iso = parts[3] ?? '';
      const subject = parts.slice(4).join(sep);
      const { hour, dayOfWeek, timestampMs } = parseLocalTimeFromIso(iso);
      parsedAll.push({
        hash,
        authorName,
        authorEmail,
        timestampMs,
        localHour: hour,
        localDayOfWeek: dayOfWeek,
        subject,
      });
    }
  }

  const inWindow = parsedAll.filter((c) => c.timestampMs >= windowStartMs);

  const contributorMap = new Map<string, { name: string; email: string; commits: number }>();
  let weekendCommits = 0;
  let lateNightCommits = 0;
  let conventionalCommits = 0;

  for (const commit of inWindow) {
    const key = commit.authorEmail || commit.authorName.toLowerCase();
    const existing = contributorMap.get(key);
    if (existing) {
      existing.commits += 1;
    } else {
      contributorMap.set(key, { name: commit.authorName, email: commit.authorEmail, commits: 1 });
    }

    if (commit.localDayOfWeek === 0 || commit.localDayOfWeek === 6) {
      weekendCommits += 1;
    }
    if (commit.localHour >= 22 || commit.localHour < 5) {
      lateNightCommits += 1;
    }
    if (CONVENTIONAL_COMMIT_RE.test(commit.subject)) {
      conventionalCommits += 1;
    }
  }

  const sortedContributors = Array.from(contributorMap.values()).sort(
    (a, b) => b.commits - a.commits,
  );
  const totalInWindow = inWindow.length;
  const counts = sortedContributors.map((c) => c.commits);

  const busFactor50 = calculateBusFactor(counts, totalInWindow, 0.5);
  const busFactor80 = calculateBusFactor(counts, totalInWindow, 0.8);

  const topContributors: ContributorStat[] = sortedContributors.slice(0, 8).map((c) => ({
    name: c.name,
    email: c.email,
    commits: c.commits,
    sharePercent: totalInWindow > 0 ? Math.round((c.commits / totalInWindow) * 1000) / 10 : 0,
  }));

  const weekendCommitRatio = totalInWindow > 0 ? weekendCommits / totalInWindow : 0;
  const lateNightCommitRatio = totalInWindow > 0 ? lateNightCommits / totalInWindow : 0;
  const conventionalCommitRatio = totalInWindow > 0 ? conventionalCommits / totalInWindow : 0;

  let burnoutRisk: 'low' | 'moderate' | 'elevated' = 'low';
  if (totalInWindow >= 15) {
    const offHoursSignals =
      (weekendCommitRatio >= 0.35 ? 1 : 0) +
      (lateNightCommitRatio >= 0.3 ? 1 : 0) +
      (busFactor50 === 1 && totalInWindow >= 30 ? 1 : 0);
    if (offHoursSignals >= 2) {
      burnoutRisk = 'elevated';
    } else if (offHoursSignals === 1) {
      burnoutRisk = 'moderate';
    }
  }

  const weeklyVelocity = buildWeeklyVelocity(parsedAll, now, 12);
  const trend = computeTrend(weeklyVelocity, daysSinceLastCommit);

  const tagsRes = runGit(targetDir, ['tag', '--sort=-creatordate']);
  const tags = tagsRes.ok
    ? tagsRes.stdout
        .split(/\r?\n/)
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  const hotspots = parseHotspots(targetDir, sinceIso);

  return {
    isGitRepo: true,
    windowDays,
    defaultBranch,
    totalCommitsInWindow: totalInWindow,
    totalCommitsAllTime,
    daysSinceLastCommit,
    lastCommitIso,
    uniqueContributors: sortedContributors.length,
    busFactor50,
    busFactor80,
    topContributors,
    weeklyVelocity,
    trend,
    weekendCommitRatio,
    lateNightCommitRatio,
    burnoutRisk,
    conventionalCommitRatio,
    releaseTagCount: tags.length,
    latestTag: tags[0] ?? null,
    hotspots,
  };
}
