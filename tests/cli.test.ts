import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { runCli } from '../src/cli.js';

describe('CLI end-to-end', () => {
  it('scaffolds .repopulse.json with init and refuses to overwrite an existing config', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-cli-init-'));
    try {
      const code1 = await runCli(['init', dir]);
      assert.equal(code1, 0);
      assert.ok(fs.existsSync(path.join(dir, '.repopulse.json')));

      const code2 = await runCli(['init', dir]);
      assert.equal(code2, 1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('writes SVG badge and JSON/HTML outputs and enforces --min-score exit codes', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-cli-run-'));
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-cli-out-'));
    try {
      fs.writeFileSync(path.join(dir, 'README.md'), '# Minimal\n');

      const badgePath = path.join(outDir, 'pulse.svg');
      assert.equal(await runCli(['badge', dir, '--output', badgePath]), 0);
      assert.ok(fs.readFileSync(badgePath, 'utf8').includes('<svg '));

      const htmlPath = path.join(outDir, 'report.html');
      assert.equal(await runCli(['audit', dir, '--format', 'html', '--output', htmlPath]), 0);
      assert.ok(fs.readFileSync(htmlPath, 'utf8').includes('<!doctype html>'));

      // Minimal repo will score well below 95 -> expect non-zero gate failure (exit 1)
      const failCode = await runCli(['score', dir, '--min-score', '95', '--no-color']);
      assert.equal(failCode, 1);

      // --report-only skips policy gates so CI artifact generation never needs `|| true`
      const reportOnlyCode = await runCli(['audit', dir, '--min-score', '95', '--report-only', '--no-color']);
      assert.equal(reportOnlyCode, 0);

      // Passing credentials via --token CLI flag is rejected to prevent argv exposure
      const tokenArgCode = await runCli(['impact', 'demo/pkg', '--token', 'secret-value']);
      assert.equal(tokenArgCode, 2);
      const tokenEqCode = await runCli(['impact', 'demo/pkg', '--token=secret-value']);
      assert.equal(tokenEqCode, 2);

      // Invalid format -> exit 2
      const badArgsCode = await runCli(['audit', dir, '--format', 'xml']);
      assert.equal(badArgsCode, 2);

      // Missing repo argument for impact -> exit 2
      const missingImpactArg = await runCli(['impact']);
      assert.equal(missingImpactArg, 2);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
      fs.rmSync(outDir, { recursive: true, force: true });
    }
  });
});
