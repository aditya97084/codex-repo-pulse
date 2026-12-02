export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export type LetterGrade = 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';

export type OutputFormat = 'terminal' | 'json' | 'markdown' | 'html' | 'sarif';

export type ActivityTrend = 'rising' | 'steady' | 'cooling' | 'dormant' | 'unavailable';

export interface Finding {
  id: string;
  pillar: 'governance' | 'engineering' | 'security' | 'activity';
  severity: Severity;
  title: string;
  message: string;
  file?: string;
  line?: number;
  recommendation: string;
}

export interface LicenseInfo {
  present: boolean;
  file?: string;
  spdxId: string | null;
  osiApproved: boolean;
}

export interface ReadmeAnalysis {
  present: boolean;
  file?: string;
  wordCount: number;
  hasInstallSection: boolean;
  hasUsageSection: boolean;
  hasCodeBlocks: boolean;
  brokenLocalLinks: string[];
}

export interface CiWorkflowAudit {
  present: boolean;
  workflowFiles: string[];
  hasTestStep: boolean;
  swallowsErrors: string[];
  outdatedActions: string[];
}

export interface PackageManifestInfo {
  ecosystem: 'node' | 'python' | 'rust' | 'go' | 'unknown';
  file?: string;
  name?: string;
  version?: string;
  hasDescription: boolean;
  hasRepository: boolean;
  hasLicenseField: boolean;
  hasDummyTestScript: boolean;
}

export interface GovernanceReport {
  license: LicenseInfo;
  readme: ReadmeAnalysis;
  hasContributing: boolean;
  hasCodeOfConduct: boolean;
  hasSecurityPolicy: boolean;
  hasChangelog: boolean;
  hasIssueTemplates: boolean;
  hasPrTemplate: boolean;
  hasCodeowners: boolean;
  hasDependencyAutomation: boolean;
  ci: CiWorkflowAudit;
  hasTestFiles: boolean;
  testFileCount: number;
  manifest: PackageManifestInfo;
}

export interface ContributorStat {
  name: string;
  email: string;
  commits: number;
  sharePercent: number;
}

export interface FileHotspot {
  file: string;
  touches: number;
  additions: number;
  deletions: number;
}

export interface WeeklyBucket {
  weekStart: string;
  commits: number;
}

export interface GitTelemetryReport {
  isGitRepo: boolean;
  windowDays: number;
  defaultBranch?: string;
  totalCommitsInWindow: number;
  totalCommitsAllTime: number;
  daysSinceLastCommit: number | null;
  lastCommitIso: string | null;
  uniqueContributors: number;
  busFactor50: number;
  busFactor80: number;
  topContributors: ContributorStat[];
  weeklyVelocity: WeeklyBucket[];
  trend: ActivityTrend;
  weekendCommitRatio: number;
  lateNightCommitRatio: number;
  burnoutRisk: 'low' | 'moderate' | 'elevated' | 'unavailable';
  conventionalCommitRatio: number;
  releaseTagCount: number;
  latestTag: string | null;
  hotspots: FileHotspot[];
}

export interface SecretHit {
  ruleId: string;
  label: string;
  file: string;
  line: number;
  redactedMatch: string;
}

export interface LargeTrackedFile {
  file: string;
  sizeBytes: number;
}

export interface SecurityHygieneReport {
  scannedFiles: number;
  skippedFiles: number;
  scanTruncated: boolean;
  maxScanFiles: number;
  secrets: SecretHit[];
  trackedEnvFiles: string[];
  trackedBuildArtifacts: string[];
  brokenGitlinks: string[];
  largeTrackedFiles: LargeTrackedFile[];
  hasGitignore: boolean;
}

export interface PillarScore {
  name: 'governance' | 'engineering' | 'security' | 'activity';
  label: string;
  score: number;
  maxScore: number;
  percentage: number;
}

export interface AuditSummary {
  totalScore: number;
  maxScore: number;
  grade: LetterGrade;
  pillars: PillarScore[];
  findingCounts: Record<Severity, number>;
}

export interface AuditReport {
  schemaVersion: '1.0.0';
  toolVersion: string;
  generatedAt: string;
  targetPath: string;
  repoName: string;
  summary: AuditSummary;
  governance: GovernanceReport;
  git: GitTelemetryReport;
  security: SecurityHygieneReport;
  findings: Finding[];
}

export interface RepoPulseConfig {
  windowDays: number;
  minScore: number;
  failOnSecrets: boolean;
  maxTrackedFileBytes: number;
  maxScanFiles: number;
  ignorePaths: string[];
  allowSecretPatterns: string[];
  disableRules: string[];
}

export interface AuditOptions {
  windowDays?: number;
  configPath?: string;
  ignorePaths?: string[];
  maxTrackedFileBytes?: number;
  maxScanFiles?: number;
  now?: Date;
}
