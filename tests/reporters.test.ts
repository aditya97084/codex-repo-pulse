import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import {
  auditRepository,
  formatReport,
  renderSvgBadge,
} from '../src/index.js';

describe('reporters', () => {
  it('renders terminal, JSON, Markdown, HTML, SVG badge, and SARIF 2.1.0 cleanly', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-rep-'));
    try {
      fs.writeFileSync(path.join(dir, 'README.md'), '# Demo <script>alert(1)</script>\n');
      const report = auditRepository(dir);

      const terminal = formatReport(report, 'terminal', { useColor: false });
      assert.ok(terminal.includes('Overall Health'));
      assert.ok(!terminal.includes('\x1b['));

      const jsonRaw = formatReport(report, 'json');
      const parsedJson = JSON.parse(jsonRaw) as { schemaVersion: string; summary: { totalScore: number } };
      assert.equal(parsedJson.schemaVersion, '1.0.0');
      assert.equal(parsedJson.summary.totalScore, report.summary.totalScore);

      const md = formatReport(report, 'markdown');
      assert.ok(md.includes('# Repository Health Report:'));
      assert.ok(md.includes('## Pillar Breakdown'));

      const html = formatReport(report, 'html');
      assert.ok(html.startsWith('<!doctype html>'));
      assert.ok(html.includes('Overall Health'));
      assert.ok(!html.includes('<script>alert(1)</script>'));

      const badge = renderSvgBadge(report, 'health');
      assert.ok(badge.startsWith('<svg '));
      assert.ok(badge.includes('health'));
      assert.ok(badge.includes(`${report.summary.totalScore}/100`));

      const sarifRaw = formatReport(report, 'sarif');
      const sarif = JSON.parse(sarifRaw) as {
        version: string;
        runs: Array<{ tool: { driver: { name: string } }; results: unknown[] }>;
      };
      assert.equal(sarif.version, '2.1.0');
      assert.equal(sarif.runs[0]?.tool.driver.name, 'codex-repo-pulse');
      assert.ok((sarif.runs[0]?.results.length ?? 0) > 0);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fully XML-escapes quotes, angle brackets, apostrophes, and control chars in SVG badge labels', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-badge-xss-'));
    try {
      fs.writeFileSync(path.join(dir, 'README.md'), '# Badge Escaping\n');
      const report = auditRepository(dir);
      const maliciousLabel = `foo" onload="alert('xss')"><script>x</script>&\u0007`;
      const svg = renderSvgBadge(report, maliciousLabel);

      assert.ok(!svg.includes('<script>'));
      assert.ok(!svg.includes('onload="alert'));
      assert.ok(!svg.includes('\u0007'));
      assert.ok(svg.includes('&quot;'));
      assert.ok(svg.includes('&lt;script&gt;'));
      assert.ok(svg.includes('&#39;xss&#39;'));
      assert.ok(svg.includes('&amp;'));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
