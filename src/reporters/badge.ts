import type { AuditReport } from '../types.js';

function badgeColor(score: number): string {
  if (score >= 90) return '#059669';
  if (score >= 80) return '#16a34a';
  if (score >= 65) return '#d97706';
  return '#dc2626';
}

export function renderSvgBadge(report: AuditReport, label = 'repo pulse'): string {
  const value = `${report.summary.totalScore}/100 (${report.summary.grade})`;
  const leftWidth = Math.max(68, label.length * 7 + 16);
  const rightWidth = Math.max(84, value.length * 7 + 16);
  const totalWidth = leftWidth + rightWidth;
  const color = badgeColor(report.summary.totalScore);

  const safeLabel = label.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const safeValue = value.replace(/&/g, '&amp;').replace(/</g, '&lt;');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="20" role="img" aria-label="${safeLabel}: ${safeValue}">
  <title>${safeLabel}: ${safeValue}</title>
  <clipPath id="r">
    <rect width="${totalWidth}" height="20" rx="3" fill="#fff"/>
  </clipPath>
  <g clip-path="url(#r)">
    <rect width="${leftWidth}" height="20" fill="#334155"/>
    <rect x="${leftWidth}" width="${rightWidth}" height="20" fill="${color}"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
    <text x="${Math.round(leftWidth / 2)}" y="14">${safeLabel}</text>
    <text x="${Math.round(leftWidth + rightWidth / 2)}" y="14" font-weight="bold">${safeValue}</text>
  </g>
</svg>
`;
}
