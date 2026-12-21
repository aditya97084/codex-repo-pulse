import * as fs from 'node:fs';
import * as path from 'node:path';
import { analyzeGitTelemetry } from './analyzers/git-telemetry.js';
import { analyzeGovernance } from './analyzers/governance.js';
import { analyzeSecurityHygiene } from './analyzers/security.js';
import { createStarterConfig, DEFAULT_CONFIG, loadConfig } from './config.js';
import {
  CLAUDE_OSS_PROGRAM_URL,
  collectImpactEvidence,
  renderImpactMarkdown,
  summarizeExternalContributors,
  type ImpactReport,
} from './evidence.js';
import { renderSvgBadge } from './reporters/badge.js';
import { renderHtmlReport } from './reporters/html.js';
import { renderJsonReport } from './reporters/json.js';
import { renderMarkdownReport } from './reporters/markdown.js';
import { renderSarifReport } from './reporters/sarif.js';
import { renderHotspotsTerminal, renderTerminalReport } from './reporters/terminal.js';
import { evaluateAudit, scoreToGrade } from './scoring.js';
import type { AuditOptions, AuditReport, OutputFormat, RepoPulseConfig } from './types.js';

export const TOOL_VERSION = '1.1.0';

export function auditRepository(targetDir: string, options: AuditOptions = {}): AuditReport {
  const resolvedPath = path.resolve(targetDir);
  if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isDirectory()) {
    throw new Error(`Target path is not an existing directory: ${resolvedPath}`);
  }

  const baseConfig = loadConfig(resolvedPath, options.configPath);
  const config: RepoPulseConfig = {
    ...baseConfig,
    windowDays: options.windowDays ?? baseConfig.windowDays,
    maxTrackedFileBytes: options.maxTrackedFileBytes ?? baseConfig.maxTrackedFileBytes,
    maxScanFiles: options.maxScanFiles ?? baseConfig.maxScanFiles,
    ignorePaths: options.ignorePaths
      ? Array.from(new Set([...baseConfig.ignorePaths, ...options.ignorePaths]))
      : baseConfig.ignorePaths,
  };

  const now = options.now ?? new Date();
  const governance = analyzeGovernance(resolvedPath, config);
  const git = analyzeGitTelemetry(resolvedPath, config.windowDays, now);
  const security = analyzeSecurityHygiene(resolvedPath, config);
  const { summary, findings } = evaluateAudit(governance, git, security, config);

  const repoName = governance.manifest.name ?? path.basename(resolvedPath);

  return {
    schemaVersion: '1.0.0',
    toolVersion: TOOL_VERSION,
    generatedAt: now.toISOString(),
    targetPath: resolvedPath,
    repoName,
    summary,
    governance,
    git,
    security,
    findings,
  };
}

export function formatReport(
  report: AuditReport,
  format: OutputFormat,
  options: { useColor?: boolean } = {},
): string {
  switch (format) {
    case 'terminal':
      return renderTerminalReport(report, options.useColor ?? true);
    case 'json':
      return renderJsonReport(report);
    case 'markdown':
      return renderMarkdownReport(report);
    case 'html':
      return renderHtmlReport(report);
    case 'sarif':
      return renderSarifReport(report);
  }
}

export {
  analyzeGitTelemetry,
  analyzeGovernance,
  analyzeSecurityHygiene,
  CLAUDE_OSS_PROGRAM_URL,
  collectImpactEvidence,
  createStarterConfig,
  DEFAULT_CONFIG,
  evaluateAudit,
  loadConfig,
  renderHotspotsTerminal,
  renderHtmlReport,
  renderImpactMarkdown,
  renderJsonReport,
  renderMarkdownReport,
  renderSarifReport,
  renderSvgBadge,
  renderTerminalReport,
  scoreToGrade,
  summarizeExternalContributors,
};

export type { ImpactReport };
export type * from './types.js';
