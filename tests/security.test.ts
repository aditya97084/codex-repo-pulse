import * as assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { analyzeSecurityHygiene, DEFAULT_CONFIG } from '../src/index.js';

function git(cwd: string, args: string[]): void {
  execFileSync('git', args, { cwd, stdio: 'ignore' });
}

describe('analyzeSecurityHygiene', () => {
  it('detects synthetic secrets, honors inline ignore comments, and flags tracked .env and dist artifacts', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-sec-'));
    try {
      git(dir, ['init', '-b', 'main']);
      git(dir, ['config', 'user.name', 'Tester']);
      git(dir, ['config', 'user.email', 'tester@example.com']);

      // Build synthetic fixtures at runtime so static push-protection scanners never trigger.
      const fakeAwsKey = ['AKIA', '1234567890ABCDEF'].join('');
      const fakeGhToken = ['ghp_', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'].join('');
      const ignoredAwsKey = ['AKIA', 'ZZZZZZZZZZZZZZZZ'].join('');

      fs.writeFileSync(
        path.join(dir, 'config.ts'),
        [
          `export const aws = "${fakeAwsKey}";`,
          `export const gh = "${fakeGhToken}";`,
          `export const safe = "${ignoredAwsKey}"; // repo-pulse:ignore`,
        ].join('\n'),
      );

      fs.writeFileSync(path.join(dir, '.env'), 'DATABASE_URL=postgres://localhost/dev\n');
      fs.writeFileSync(path.join(dir, '.env.example'), 'DATABASE_URL=postgres://localhost/example\n');
      fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'dist', 'bundle.js'), 'console.log("built");\n');

      git(dir, ['add', 'config.ts', '.env', '.env.example', 'dist/bundle.js']);
      git(dir, ['commit', '-m', 'chore: seed security test repo']);

      const report = analyzeSecurityHygiene(dir, DEFAULT_CONFIG);
      assert.equal(report.secrets.length, 2);
      const ruleIds = report.secrets.map((s) => s.ruleId).sort();
      assert.deepEqual(ruleIds, ['SEC-AWS-KEY', 'SEC-GH-TOKEN']);
      assert.ok(report.secrets[0]?.redactedMatch.includes('...'));
      assert.deepEqual(report.trackedEnvFiles, ['.env']);
      assert.deepEqual(report.trackedBuildArtifacts, ['dist/bundle.js']);
      assert.equal(report.hasGitignore, false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('respects allowSecretPatterns from configuration', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-sec-allow-'));
    try {
      const syntheticKey = ['AKIA', '0000000000000000'].join('');
      fs.writeFileSync(path.join(dir, 'example.txt'), `key=${syntheticKey}\n`);

      const report = analyzeSecurityHygiene(dir, {
        ...DEFAULT_CONFIG,
        allowSecretPatterns: ['^AKIA0+$'],
      });
      assert.equal(report.secrets.length, 0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
