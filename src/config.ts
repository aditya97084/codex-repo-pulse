import * as fs from 'node:fs';
import * as path from 'node:path';
import type { RepoPulseConfig } from './types.js';

export const DEFAULT_CONFIG: RepoPulseConfig = {
  windowDays: 90,
  minScore: 0,
  failOnSecrets: false,
  maxTrackedFileBytes: 1_048_576, // 1 MiB
  maxScanFiles: 10_000,
  ignorePaths: [
    '.git',
    'node_modules',
    'dist',
    'build',
    'out',
    '.next',
    '.test-dist',
    'coverage',
    'vendor',
    'target',
    '__pycache__',
    '.venv',
    'venv',
  ],
  allowSecretPatterns: [],
  disableRules: [],
};

export function loadConfig(targetDir: string, explicitConfigPath?: string): RepoPulseConfig {
  const candidate = explicitConfigPath
    ? path.resolve(explicitConfigPath)
    : path.join(targetDir, '.repopulse.json');

  if (!fs.existsSync(candidate)) {
    if (explicitConfigPath) {
      throw new Error(`Config file not found: ${candidate}`);
    }
    return { ...DEFAULT_CONFIG, ignorePaths: [...DEFAULT_CONFIG.ignorePaths] };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(candidate, 'utf8'));
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid JSON in ${candidate}: ${reason}`);
  }

  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`Config file ${candidate} must contain a JSON object.`);
  }

  const record = raw as Record<string, unknown>;

  const windowDays =
    typeof record.windowDays === 'number' && Number.isFinite(record.windowDays) && record.windowDays >= 7
      ? Math.round(record.windowDays)
      : DEFAULT_CONFIG.windowDays;

  const minScore =
    typeof record.minScore === 'number' && Number.isFinite(record.minScore)
      ? Math.max(0, Math.min(100, Math.round(record.minScore)))
      : DEFAULT_CONFIG.minScore;

  const failOnSecrets =
    typeof record.failOnSecrets === 'boolean' ? record.failOnSecrets : DEFAULT_CONFIG.failOnSecrets;

  const maxTrackedFileBytes =
    typeof record.maxTrackedFileBytes === 'number' &&
    Number.isFinite(record.maxTrackedFileBytes) &&
    record.maxTrackedFileBytes >= 1024
      ? Math.round(record.maxTrackedFileBytes)
      : DEFAULT_CONFIG.maxTrackedFileBytes;

  const maxScanFiles =
    typeof record.maxScanFiles === 'number' &&
    Number.isFinite(record.maxScanFiles) &&
    record.maxScanFiles >= 1
      ? Math.round(record.maxScanFiles)
      : DEFAULT_CONFIG.maxScanFiles;

  const extraIgnores = Array.isArray(record.ignorePaths)
    ? record.ignorePaths.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    : [];

  const allowSecretPatterns = Array.isArray(record.allowSecretPatterns)
    ? record.allowSecretPatterns.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    : [];

  const disableRules = Array.isArray(record.disableRules)
    ? record.disableRules.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    : [];

  return {
    windowDays,
    minScore,
    failOnSecrets,
    maxTrackedFileBytes,
    maxScanFiles,
    ignorePaths: Array.from(new Set([...DEFAULT_CONFIG.ignorePaths, ...extraIgnores])),
    allowSecretPatterns,
    disableRules,
  };
}

export function createStarterConfig(): string {
  return (
    JSON.stringify(
      {
        windowDays: 90,
        minScore: 75,
        failOnSecrets: true,
        maxTrackedFileBytes: 1048576,
        maxScanFiles: 10000,
        ignorePaths: ['fixtures', 'testdata'],
        allowSecretPatterns: [],
        disableRules: [],
      },
      null,
      2,
    ) + '\n'
  );
}
