import type { AuditReport, Severity } from '../types.js';

function toSarifLevel(severity: Severity): 'error' | 'warning' | 'note' {
  switch (severity) {
    case 'critical':
    case 'high':
      return 'error';
    case 'medium':
      return 'warning';
    case 'low':
    case 'info':
      return 'note';
  }
}

/**
 * Generates a SARIF 2.1.0 document compatible with GitHub Code Scanning.
 */
export function renderSarifReport(report: AuditReport): string {
  const uniqueRules = new Map<string, { id: string; shortDescription: { text: string }; help: { text: string } }>();

  for (const finding of report.findings) {
    if (!uniqueRules.has(finding.id)) {
      uniqueRules.set(finding.id, {
        id: finding.id,
        shortDescription: { text: finding.title },
        help: { text: finding.recommendation },
      });
    }
  }

  const results = report.findings.map((finding) => ({
    ruleId: finding.id,
    level: toSarifLevel(finding.severity),
    message: {
      text: `${finding.message} Recommendation: ${finding.recommendation}`,
    },
    locations: [
      {
        physicalLocation: {
          artifactLocation: {
            uri: finding.file ?? 'README.md',
          },
          region: {
            startLine: finding.line ?? 1,
          },
        },
      },
    ],
  }));

  const sarif = {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'codex-repo-pulse',
            version: report.toolVersion,
            informationUri: 'https://github.com/aditya97084/codex-repo-pulse',
            rules: Array.from(uniqueRules.values()),
          },
        },
        results,
      },
    ],
  };

  return JSON.stringify(sarif, null, 2) + '\n';
}
