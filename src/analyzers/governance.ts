import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  CiWorkflowAudit,
  GovernanceReport,
  LicenseInfo,
  PackageManifestInfo,
  ReadmeAnalysis,
  RepoPulseConfig,
} from '../types.js';
import { dirExists, fileExists, findFirstExisting, readTextSafe, walkFilesDetailed } from '../utils/fs.js';

const OSI_APPROVED_SPDX = new Set([
  'MIT',
  'Apache-2.0',
  'GPL-3.0-only',
  'GPL-2.0-only',
  'LGPL-3.0-only',
  'AGPL-3.0-only',
  'BSD-3-Clause',
  'BSD-2-Clause',
  'ISC',
  'MPL-2.0',
  'Unlicense',
  '0BSD',
]);

function detectSpdxFromText(content: string): string | null {
  const normalized = content.replace(/\s+/g, ' ');
  if (/MIT License/i.test(normalized) || /Permission is hereby granted, free of charge/i.test(normalized)) {
    return 'MIT';
  }
  if (/Apache License\s*,?\s*Version 2\.0/i.test(normalized)) {
    return 'Apache-2.0';
  }
  if (/GNU AFFERO GENERAL PUBLIC LICENSE\s*Version 3/i.test(normalized)) {
    return 'AGPL-3.0-only';
  }
  if (/GNU LESSER GENERAL PUBLIC LICENSE\s*Version 3/i.test(normalized)) {
    return 'LGPL-3.0-only';
  }
  if (/GNU GENERAL PUBLIC LICENSE\s*Version 3/i.test(normalized)) {
    return 'GPL-3.0-only';
  }
  if (/GNU GENERAL PUBLIC LICENSE\s*Version 2/i.test(normalized)) {
    return 'GPL-2.0-only';
  }
  if (/Mozilla Public License Version 2\.0/i.test(normalized)) {
    return 'MPL-2.0';
  }
  if (
    /Redistribution and use in source and binary forms/i.test(normalized) &&
    /Neither the name of/i.test(normalized)
  ) {
    return 'BSD-3-Clause';
  }
  if (/Redistribution and use in source and binary forms/i.test(normalized)) {
    return 'BSD-2-Clause';
  }
  if (/ISC License/i.test(normalized) || /Permission to use, copy, modify, and\/or distribute/i.test(normalized)) {
    return 'ISC';
  }
  if (/This is free and unencumbered software released into the public domain/i.test(normalized)) {
    return 'Unlicense';
  }
  return null;
}

function analyzeLicense(targetDir: string): LicenseInfo {
  const file = findFirstExisting(targetDir, [
    'LICENSE',
    'LICENSE.md',
    'LICENSE.txt',
    'LICENCE',
    'LICENCE.md',
    'COPYING',
  ]);
  if (!file) {
    return { present: false, spdxId: null, osiApproved: false };
  }
  const text = readTextSafe(path.join(targetDir, file)) ?? '';
  const spdxId = detectSpdxFromText(text);
  return {
    present: true,
    file,
    spdxId,
    osiApproved: spdxId !== null && OSI_APPROVED_SPDX.has(spdxId),
  };
}

function analyzeReadme(targetDir: string): ReadmeAnalysis {
  const file = findFirstExisting(targetDir, ['README.md', 'readme.md', 'README.MD', 'docs/README.md']);
  if (!file) {
    return {
      present: false,
      wordCount: 0,
      hasInstallSection: false,
      hasUsageSection: false,
      hasCodeBlocks: false,
      brokenLocalLinks: [],
    };
  }

  const absFile = path.join(targetDir, file);
  const content = readTextSafe(absFile) ?? '';

  // Strip fenced code blocks before link and word checks.
  const withoutCode = content.replace(/```[\s\S]*?```/g, ' ');
  const wordCount = withoutCode
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0).length;

  const hasInstallSection = /^#{1,4}\s+.*(install|getting started|quick start|setup)/im.test(content);
  const hasUsageSection = /^#{1,4}\s+.*(usage|examples?|commands?|api|cli)/im.test(content);
  const hasCodeBlocks = /```[\s\S]*?```/.test(content);

  const brokenLocalLinks: string[] = [];
  const baseDir = path.dirname(absFile);
  const linkRegex = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(withoutCode)) !== null) {
    const rawTarget = match[1] ?? '';
    if (
      !rawTarget ||
      rawTarget.startsWith('#') ||
      rawTarget.startsWith('http://') ||
      rawTarget.startsWith('https://') ||
      rawTarget.startsWith('mailto:') ||
      rawTarget.startsWith('data:')
    ) {
      continue;
    }
    const rawPathPart = rawTarget.split('#')[0]?.split('?')[0] ?? '';
    if (!rawPathPart) continue;
    let cleanTarget = rawPathPart;
    try {
      cleanTarget = decodeURIComponent(rawPathPart);
    } catch {
      // Malformed percent-encoding in link target; fall back to raw string without crashing.
      cleanTarget = rawPathPart;
    }
    const resolved = path.resolve(baseDir, cleanTarget);
    if (!fs.existsSync(resolved)) {
      brokenLocalLinks.push(rawTarget);
    }
  }

  return {
    present: true,
    file,
    wordCount,
    hasInstallSection,
    hasUsageSection,
    hasCodeBlocks,
    brokenLocalLinks: Array.from(new Set(brokenLocalLinks)),
  };
}

function analyzeCiWorkflows(targetDir: string): CiWorkflowAudit {
  const workflowFiles: string[] = [];
  const workflowsDir = path.join(targetDir, '.github', 'workflows');

  if (dirExists(workflowsDir)) {
    try {
      for (const entry of fs.readdirSync(workflowsDir)) {
        if (entry.endsWith('.yml') || entry.endsWith('.yaml')) {
          workflowFiles.push(`.github/workflows/${entry}`);
        }
      }
    } catch {
      // Ignore unreadable directory
    }
  }

  for (const alt of ['.gitlab-ci.yml', '.circleci/config.yml', 'azure-pipelines.yml']) {
    if (fileExists(path.join(targetDir, alt))) {
      workflowFiles.push(alt);
    }
  }

  let hasTestStep = false;
  const swallowsErrors: string[] = [];
  const outdatedActions: string[] = [];

  for (const rel of workflowFiles) {
    const content = readTextSafe(path.join(targetDir, rel));
    if (!content) continue;

    if (/\b(npm test|npm run test|pnpm test|yarn test|pytest|cargo test|go test|node --test|vitest|jest|unittest)\b/i.test(content)) {
      hasTestStep = true;
    }

    if (/\|\|\s*true\b/.test(content) || /continue-on-error:\s*true\b/.test(content)) {
      swallowsErrors.push(rel);
    }

    const actionMatches = content.match(/uses:\s*actions\/[a-z-]+@v[123]\b/g);
    if (actionMatches) {
      for (const item of actionMatches) {
        outdatedActions.push(`${rel}: ${item.replace(/^uses:\s*/, '')}`);
      }
    }
  }

  return {
    present: workflowFiles.length > 0,
    workflowFiles: workflowFiles.sort(),
    hasTestStep,
    swallowsErrors: Array.from(new Set(swallowsErrors)),
    outdatedActions: Array.from(new Set(outdatedActions)),
  };
}

function analyzePackageManifest(targetDir: string): PackageManifestInfo {
  const pkgPath = path.join(targetDir, 'package.json');
  if (fileExists(pkgPath)) {
    const text = readTextSafe(pkgPath);
    if (text) {
      try {
        const pkg = JSON.parse(text) as Record<string, unknown>;
        const scripts = (pkg.scripts as Record<string, unknown> | undefined) ?? {};
        const testScript = typeof scripts.test === 'string' ? scripts.test : '';
        const hasDummyTestScript =
          testScript.trim().length === 0 || /no test specified/i.test(testScript);

        return {
          ecosystem: 'node',
          file: 'package.json',
          name: typeof pkg.name === 'string' ? pkg.name : undefined,
          version: typeof pkg.version === 'string' ? pkg.version : undefined,
          hasDescription: typeof pkg.description === 'string' && pkg.description.trim().length >= 10,
          hasRepository: Boolean(pkg.repository),
          hasLicenseField: typeof pkg.license === 'string' && pkg.license.trim().length > 0,
          hasDummyTestScript,
        };
      } catch {
        return {
          ecosystem: 'node',
          file: 'package.json',
          hasDescription: false,
          hasRepository: false,
          hasLicenseField: false,
          hasDummyTestScript: true,
        };
      }
    }
  }

  const pyprojectPath = path.join(targetDir, 'pyproject.toml');
  if (fileExists(pyprojectPath)) {
    const text = readTextSafe(pyprojectPath) ?? '';
    return {
      ecosystem: 'python',
      file: 'pyproject.toml',
      hasDescription: /^\s*description\s*=/m.test(text),
      hasRepository: /(repository|homepage|source)\s*=/i.test(text),
      hasLicenseField: /^\s*license\s*=/m.test(text),
      hasDummyTestScript: false,
    };
  }

  const cargoPath = path.join(targetDir, 'Cargo.toml');
  if (fileExists(cargoPath)) {
    const text = readTextSafe(cargoPath) ?? '';
    return {
      ecosystem: 'rust',
      file: 'Cargo.toml',
      hasDescription: /^\s*description\s*=/m.test(text),
      hasRepository: /^\s*repository\s*=/m.test(text),
      hasLicenseField: /^\s*license(-file)?\s*=/m.test(text),
      hasDummyTestScript: false,
    };
  }

  const goModPath = path.join(targetDir, 'go.mod');
  if (fileExists(goModPath)) {
    return {
      ecosystem: 'go',
      file: 'go.mod',
      hasDescription: true,
      hasRepository: true,
      hasLicenseField: true,
      hasDummyTestScript: false,
    };
  }

  return {
    ecosystem: 'unknown',
    hasDescription: false,
    hasRepository: false,
    hasLicenseField: false,
    hasDummyTestScript: false,
  };
}

function countTestFiles(targetDir: string, ignorePaths: string[], maxScanFiles: number): number {
  const ignore = new Set(ignorePaths);
  const { files } = walkFilesDetailed(targetDir, ignore, maxScanFiles);
  const testPattern = /(^|\/)(tests?|__tests__|spec)\/.*\.(ts|tsx|js|jsx|mjs|cjs|py|rs|go)$|\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs)$|_test\.(go|py)$|^test_.*\.py$/i;
  return files.filter((rel) => testPattern.test(rel)).length;
}

export function analyzeGovernance(targetDir: string, config: RepoPulseConfig): GovernanceReport {
  const license = analyzeLicense(targetDir);
  const readme = analyzeReadme(targetDir);
  const ci = analyzeCiWorkflows(targetDir);
  const manifest = analyzePackageManifest(targetDir);
  const testFileCount = countTestFiles(targetDir, config.ignorePaths, config.maxScanFiles);

  const hasContributing = Boolean(
    findFirstExisting(targetDir, ['CONTRIBUTING.md', '.github/CONTRIBUTING.md', 'docs/CONTRIBUTING.md']),
  );
  const hasCodeOfConduct = Boolean(
    findFirstExisting(targetDir, [
      'CODE_OF_CONDUCT.md',
      '.github/CODE_OF_CONDUCT.md',
      'docs/CODE_OF_CONDUCT.md',
    ]),
  );
  const hasSecurityPolicy = Boolean(
    findFirstExisting(targetDir, ['SECURITY.md', '.github/SECURITY.md', 'docs/SECURITY.md']),
  );
  const hasChangelog = Boolean(
    findFirstExisting(targetDir, ['CHANGELOG.md', 'HISTORY.md', 'RELEASES.md']),
  );
  const hasIssueTemplates =
    dirExists(path.join(targetDir, '.github', 'ISSUE_TEMPLATE')) ||
    Boolean(findFirstExisting(targetDir, ['.github/ISSUE_TEMPLATE.md', 'ISSUE_TEMPLATE.md']));
  const hasPrTemplate = Boolean(
    findFirstExisting(targetDir, [
      '.github/PULL_REQUEST_TEMPLATE.md',
      '.github/pull_request_template.md',
      'PULL_REQUEST_TEMPLATE.md',
    ]),
  );
  const hasCodeowners = Boolean(
    findFirstExisting(targetDir, ['.github/CODEOWNERS', 'CODEOWNERS', 'docs/CODEOWNERS']),
  );
  const hasDependencyAutomation = Boolean(
    findFirstExisting(targetDir, [
      '.github/dependabot.yml',
      '.github/dependabot.yaml',
      'renovate.json',
      '.github/renovate.json',
    ]),
  );

  return {
    license,
    readme,
    hasContributing,
    hasCodeOfConduct,
    hasSecurityPolicy,
    hasChangelog,
    hasIssueTemplates,
    hasPrTemplate,
    hasCodeowners,
    hasDependencyAutomation,
    ci,
    hasTestFiles: testFileCount > 0,
    testFileCount,
    manifest,
  };
}
