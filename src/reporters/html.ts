import type { AuditReport } from '../types.js';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function scoreAccent(score: number): string {
  if (score >= 85) return '#10b981';
  if (score >= 65) return '#f59e0b';
  return '#ef4444';
}

export function renderHtmlReport(report: AuditReport): string {
  const accent = scoreAccent(report.summary.totalScore);
  const circumference = 2 * Math.PI * 52;
  const dashOffset = circumference * (1 - report.summary.totalScore / 100);

  const maxWeekly = Math.max(1, ...report.git.weeklyVelocity.map((b) => b.commits));
  const barSvgWidth = 420;
  const barSvgHeight = 110;
  const barGap = 8;
  const barCount = Math.max(1, report.git.weeklyVelocity.length);
  const barWidth = Math.floor((barSvgWidth - barGap * (barCount - 1)) / barCount);

  const weeklyBars = report.git.weeklyVelocity
    .map((bucket, idx) => {
      const h = Math.max(4, Math.round((bucket.commits / maxWeekly) * 82));
      const x = idx * (barWidth + barGap);
      const y = 92 - h;
      return `<g>
        <rect x="${x}" y="${y}" width="${barWidth}" height="${h}" rx="4" fill="${bucket.commits > 0 ? '#38bdf8' : 'var(--border)'}">
          <title>${escapeHtml(bucket.weekStart)}: ${bucket.commits} commit(s)</title>
        </rect>
        <text x="${x + barWidth / 2}" y="106" text-anchor="middle" font-size="9" fill="var(--muted)">${bucket.commits}</text>
      </g>`;
    })
    .join('\n');

  const pillarCards = report.summary.pillars
    .map(
      (p) => `<div class="pillar-row">
        <div class="pillar-head">
          <span>${escapeHtml(p.label)}</span>
          <strong>${p.score}/${p.maxScore} (${p.percentage}%)</strong>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${p.percentage}%;background:${scoreAccent(p.percentage)}"></div></div>
      </div>`,
    )
    .join('\n');

  const hotspotRows =
    report.git.hotspots.length === 0
      ? '<p class="muted">No file churn data in the selected window.</p>'
      : `<table>
          <thead><tr><th>File</th><th>Touches</th><th>Diff</th></tr></thead>
          <tbody>
            ${report.git.hotspots
              .slice(0, 8)
              .map(
                (h) => `<tr>
                  <td><code>${escapeHtml(h.file)}</code></td>
                  <td>${h.touches}</td>
                  <td><span class="add">+${h.additions}</span> <span class="del">-${h.deletions}</span></td>
                </tr>`,
              )
              .join('\n')}
          </tbody>
        </table>`;

  const findingRows =
    report.findings.length === 0
      ? '<p class="ok">No issues found. All checked signals look healthy.</p>'
      : report.findings
          .map(
            (f) => `<article class="finding sev-${f.severity}">
              <div class="finding-head">
                <span class="badge sev-${f.severity}">${escapeHtml(f.severity.toUpperCase())}</span>
                <span class="rule-id">${escapeHtml(f.id)}</span>
                <strong>${escapeHtml(f.title)}</strong>
                ${f.file ? `<code class="loc">${escapeHtml(f.file)}${f.line ? `:${f.line}` : ''}</code>` : ''}
              </div>
              <p>${escapeHtml(f.message)}</p>
              <p class="rec"><strong>Fix:</strong> ${escapeHtml(f.recommendation)}</p>
            </article>`,
          )
          .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Repo Pulse — ${escapeHtml(report.repoName)}</title>
  <style>
    :root {
      --bg: #0f172a;
      --surface: #1e293b;
      --text: #e2e8f0;
      --muted: #94a3b8;
      --border: #334155;
      --code-bg: #0b1220;
    }
    [data-theme="light"] {
      --bg: #f8fafc;
      --surface: #ffffff;
      --text: #0f172a;
      --muted: #475569;
      --border: #e2e8f0;
      --code-bg: #f1f5f9;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .wrap { max-width: 1040px; margin: 0 auto; padding: 28px 20px 60px; }
    header { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; margin-bottom: 24px; }
    h1 { margin: 0; font-size: 1.5rem; letter-spacing: -0.02em; }
    .meta { color: var(--muted); font-size: 0.9rem; margin-top: 4px; }
    button.theme-btn {
      background: var(--surface); color: var(--text); border: 1px solid var(--border);
      padding: 8px 14px; border-radius: 8px; cursor: pointer; font-size: 0.85rem;
    }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 18px; margin-bottom: 20px; }
    .card {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 12px; padding: 20px;
    }
    .card h2 { margin: 0 0 14px; font-size: 1rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .score-box { display: flex; align-items: center; gap: 22px; }
    .score-meta div { margin-bottom: 6px; font-size: 0.92rem; }
    .pillar-row { margin-bottom: 12px; }
    .pillar-head { display: flex; justify-content: space-between; font-size: 0.9rem; margin-bottom: 5px; }
    .bar-track { height: 8px; background: var(--border); border-radius: 99px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 99px; }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid var(--border); }
    th { color: var(--muted); font-weight: 600; }
    code { background: var(--code-bg); padding: 2px 6px; border-radius: 5px; font-size: 0.84em; }
    .add { color: #10b981; font-weight: 600; }
    .del { color: #ef4444; font-weight: 600; }
    .finding {
      border: 1px solid var(--border); border-left: 4px solid var(--border);
      border-radius: 8px; padding: 12px 14px; margin-bottom: 10px; background: var(--code-bg);
    }
    .finding.sev-critical { border-left-color: #ef4444; }
    .finding.sev-high { border-left-color: #f97316; }
    .finding.sev-medium { border-left-color: #f59e0b; }
    .finding.sev-low { border-left-color: #38bdf8; }
    .finding-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; }
    .badge { font-size: 0.72rem; font-weight: 700; padding: 2px 7px; border-radius: 99px; background: var(--border); }
    .badge.sev-critical { background: #ef4444; color: #fff; }
    .badge.sev-high { background: #f97316; color: #fff; }
    .badge.sev-medium { background: #f59e0b; color: #0f172a; }
    .badge.sev-low { background: #38bdf8; color: #0f172a; }
    .rule-id { color: var(--muted); font-family: monospace; font-size: 0.8rem; }
    .finding p { margin: 4px 0; font-size: 0.9rem; }
    .rec { color: var(--muted); }
    .muted { color: var(--muted); }
    .ok { color: #10b981; font-weight: 600; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <h1>${escapeHtml(report.repoName)} — Repository Pulse</h1>
        <div class="meta">codex-repo-pulse v${escapeHtml(report.toolVersion)} · Generated ${escapeHtml(report.generatedAt)}</div>
      </div>
      <button class="theme-btn" id="themeToggle" type="button">Toggle Light / Dark</button>
    </header>

    <section class="grid">
      <div class="card">
        <h2>Overall Health</h2>
        <div class="score-box">
          <svg width="128" height="128" viewBox="0 0 128 128" aria-label="Health score gauge">
            <circle cx="64" cy="64" r="52" fill="none" stroke="var(--border)" stroke-width="11" />
            <circle cx="64" cy="64" r="52" fill="none" stroke="${accent}" stroke-width="11"
              stroke-linecap="round"
              stroke-dasharray="${circumference.toFixed(1)}"
              stroke-dashoffset="${dashOffset.toFixed(1)}"
              transform="rotate(-90 64 64)" />
            <text x="64" y="62" text-anchor="middle" font-size="26" font-weight="700" fill="var(--text)">${report.summary.totalScore}</text>
            <text x="64" y="82" text-anchor="middle" font-size="13" fill="var(--muted)">Grade ${escapeHtml(report.summary.grade)}</text>
          </svg>
          <div class="score-meta">
            <div><strong>License:</strong> ${escapeHtml(report.governance.license.spdxId ?? (report.governance.license.present ? 'Custom' : 'Missing'))}</div>
            <div><strong>Tests:</strong> ${report.governance.testFileCount} file(s)</div>
            <div><strong>Secrets:</strong> ${report.security.secrets.length} hit(s) across ${report.security.scannedFiles} files${
              report.security.scanTruncated
                ? ` <em>(partial: truncated at ${report.security.maxScanFiles} files)</em>`
                : ''
            }</div>
            <div><strong>Bus Factor:</strong> ${report.git.isGitRepo ? `${report.git.busFactor50} (${report.git.uniqueContributors} contributor(s))` : 'N/A'}</div>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>Pillar Scores</h2>
        ${pillarCards}
      </div>
    </section>

    <section class="grid">
      <div class="card">
        <h2>12-Week Commit Velocity (${escapeHtml(report.git.trend)})</h2>
        ${
          report.git.isGitRepo
            ? `<svg viewBox="0 0 ${barSvgWidth} ${barSvgHeight}" width="100%" height="120" role="img" aria-label="Weekly commits">${weeklyBars}</svg>
               <div class="meta">Commits (${report.git.windowDays}d): ${report.git.totalCommitsInWindow} · Conventional: ${Math.round(report.git.conventionalCommitRatio * 100)}% · Burnout risk: ${escapeHtml(report.git.burnoutRisk)}</div>`
            : '<p class="muted">Git history unavailable outside a git repository.</p>'
        }
      </div>

      <div class="card">
        <h2>File Churn Hotspots</h2>
        ${hotspotRows}
      </div>
    </section>

    <section class="card">
      <h2>Findings (${report.findings.length})</h2>
      ${findingRows}
    </section>
  </div>
  <script>
    const btn = document.getElementById('themeToggle');
    btn.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
    });
  </script>
</body>
</html>
`;
}
