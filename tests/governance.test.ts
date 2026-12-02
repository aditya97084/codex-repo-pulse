import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { analyzeGovernance, DEFAULT_CONFIG, evaluateAudit, analyzeGitTelemetry, analyzeSecurityHygiene } from '../src/index.js';

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('analyzeGovernance', () => {
  it('detects OSI-approved MIT license, README sections, and broken local links', () => {
    const dir = makeTempDir('rp-gov-');
    try {
      fs.writeFileSync(
        path.join(dir, 'LICENSE'),
        'MIT License\n\nPermission is hereby granted, free of charge, to any person obtaining a copy.',
      );
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        [
          '# Sample Tool',
          '',
          'A fast CLI tool for auditing open-source repositories. '.repeat(25),
          '',
          '## Installation',
          '```bash',
          'npm install sample-tool',
          '```',
          '',
          '## Usage',
          'See [CONTRIBUTING](CONTRIBUTING.md) and [Missing Doc](docs/DOES_NOT_EXIST.md).',
        ].join('\n'),
      );
      fs.writeFileSync(path.join(dir, 'CONTRIBUTING.md'), '# Contributing\n');

      const report = analyzeGovernance(dir, DEFAULT_CONFIG);
      assert.equal(report.license.present, true);
      assert.equal(report.license.spdxId, 'MIT');
      assert.equal(report.license.osiApproved, true);
      assert.equal(report.readme.present, true);
      assert.equal(report.readme.hasInstallSection, true);
      assert.equal(report.readme.hasUsageSection, true);
      assert.equal(report.readme.hasCodeBlocks, true);
      assert.deepEqual(report.readme.brokenLocalLinks, ['docs/DOES_NOT_EXIST.md']);
      assert.equal(report.hasContributing, true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('flags CI workflows that swallow errors and use outdated actions', () => {
    const dir = makeTempDir('rp-ci-');
    try {
      fs.mkdirSync(path.join(dir, '.github', 'workflows'), { recursive: true });
      fs.writeFileSync(
        path.join(dir, '.github', 'workflows', 'ci.yml'),
        [
          'name: CI',
          'on: [push]',
          'jobs:',
          '  build:',
          '    runs-on: ubuntu-latest',
          '    steps:',
          '      - uses: actions/checkout@v3',
          '      - run: npm run build || true',
        ].join('\n'),
      );
      fs.writeFileSync(
        path.join(dir, 'package.json'),
        JSON.stringify({
          name: 'broken-ci-demo',
          scripts: { test: 'echo "Error: no test specified" && exit 0' },
        }),
      );

      const gov = analyzeGovernance(dir, DEFAULT_CONFIG);
      assert.equal(gov.ci.present, true);
      assert.equal(gov.ci.hasTestStep, false);
      assert.deepEqual(gov.ci.swallowsErrors, ['.github/workflows/ci.yml']);
      assert.equal(gov.ci.outdatedActions.length, 1);
      assert.equal(gov.manifest.hasDummyTestScript, true);

      const git = analyzeGitTelemetry(dir, 90);
      const sec = analyzeSecurityHygiene(dir, DEFAULT_CONFIG);
      const { findings } = evaluateAudit(gov, git, sec, DEFAULT_CONFIG);
      const ids = new Set(findings.map((f) => f.id));
      assert.ok(ids.has('ENG-CI-SWALLOWS-ERRORS'));
      assert.ok(ids.has('ENG-CI-NO-TESTS'));
      assert.ok(ids.has('ENG-DUMMY-TEST-SCRIPT'));
      assert.ok(ids.has('ENG-CI-OUTDATED-ACTIONS'));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('handles malformed percent-encoded README links without crashing', () => {
    const dir = makeTempDir('rp-malformed-link-');
    try {
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        '# Malformed Links\n\nSee [bad encoding](docs/foo%ZZbar.md) and [percent](100%.md).\n',
      );
      const gov = analyzeGovernance(dir, DEFAULT_CONFIG);
      assert.equal(gov.readme.present, true);
      assert.deepEqual(gov.readme.brokenLocalLinks, ['docs/foo%ZZbar.md', '100%.md']);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
