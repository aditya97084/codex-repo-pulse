import * as assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { analyzeGitTelemetry } from '../src/index.js';

function git(cwd: string, args: string[], env: Record<string, string> = {}): void {
  execFileSync('git', args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: 'ignore',
  });
}

describe('analyzeGitTelemetry', () => {
  it('returns unavailable state for non-git directories', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-nogit-'));
    try {
      const report = analyzeGitTelemetry(dir, 90);
      assert.equal(report.isGitRepo, false);
      assert.equal(report.trend, 'unavailable');
      assert.equal(report.busFactor50, 0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('computes bus factor, file hotspots, conventional commit ratio, and tags on a real git repo', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-git-'));
    const fixedNow = new Date('2026-12-02T12:00:00Z');
    try {
      git(dir, ['init', '-b', 'main']);
      git(dir, ['config', 'user.name', 'Alice']);
      git(dir, ['config', 'user.email', 'alice@example.com']);

      const commits = [
        {
          author: 'Alice',
          email: 'alice@example.com',
          date: '2026-11-10T10:00:00+00:00',
          file: 'src/core.ts',
          content: 'export const v = 1;\n',
          msg: 'feat: initial core module',
        },
        {
          author: 'Alice',
          email: 'alice@example.com',
          date: '2026-11-18T11:00:00+00:00',
          file: 'src/core.ts',
          content: 'export const v = 2;\nexport const ok = true;\n',
          msg: 'fix(core): handle edge case',
        },
        {
          author: 'Bob',
          email: 'bob@example.com',
          date: '2026-11-25T14:00:00+00:00',
          file: 'src/core.ts',
          content: 'export const v = 3;\nexport const ok = true;\n',
          msg: 'refactor(core): simplify state',
        },
        {
          author: 'Carol',
          email: 'carol@example.com',
          date: '2026-12-01T15:00:00+00:00',
          file: 'README.md',
          content: '# Demo\n',
          msg: 'update readme',
        },
      ];

      fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
      for (const c of commits) {
        fs.writeFileSync(path.join(dir, c.file), c.content);
        git(dir, ['add', '.']);
        git(dir, ['commit', '-m', c.msg], {
          GIT_AUTHOR_NAME: c.author,
          GIT_AUTHOR_EMAIL: c.email,
          GIT_COMMITTER_NAME: c.author,
          GIT_COMMITTER_EMAIL: c.email,
          GIT_AUTHOR_DATE: c.date,
          GIT_COMMITTER_DATE: c.date,
        });
      }

      git(dir, ['tag', 'v1.0.0']);

      const report = analyzeGitTelemetry(dir, 90, fixedNow);
      assert.equal(report.isGitRepo, true);
      assert.equal(report.totalCommitsInWindow, 4);
      assert.equal(report.uniqueContributors, 3);
      assert.equal(report.busFactor50, 1); // Alice has 2/4 = 50%
      assert.equal(report.busFactor80, 3); // Need Alice(50%) + Bob(25%) + Carol(25%) to cross 80%
      assert.equal(report.conventionalCommitRatio, 0.75);
      assert.equal(report.releaseTagCount, 1);
      assert.equal(report.latestTag, 'v1.0.0');
      assert.equal(report.daysSinceLastCommit, 0);
      assert.equal(report.hotspots[0]?.file, 'src/core.ts');
      assert.equal(report.hotspots[0]?.touches, 3);
      assert.equal(report.weeklyVelocity.length, 12);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
