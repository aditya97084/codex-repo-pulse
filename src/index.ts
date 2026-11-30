import * as fs from 'fs';
import * as path from 'path';

export interface AuditResult {
  hasLicense: boolean;
  hasReadme: boolean;
  hasContributing: boolean;
  hasCIWorkflow: boolean;
  healthScore: number;
}

export function auditRepository(targetDir: string): AuditResult {
  const hasLicense = fs.existsSync(path.join(targetDir, 'LICENSE'));
  const hasReadme = fs.existsSync(path.join(targetDir, 'README.md'));
  const hasContributing = fs.existsSync(path.join(targetDir, 'CONTRIBUTING.md'));
  const hasCIWorkflow = fs.existsSync(path.join(targetDir, '.github', 'workflows'));

  let score = 0;
  if (hasLicense) score += 30;
  if (hasReadme) score += 30;
  if (hasContributing) score += 20;
  if (hasCIWorkflow) score += 20;

  return {
    hasLicense,
    hasReadme,
    hasContributing,
    hasCIWorkflow,
    healthScore: score
  };
}
