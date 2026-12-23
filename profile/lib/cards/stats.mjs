import { wrapSvg, renderDataStatusBadge } from '../svg-shell.mjs';
import { escapeXml, fmtNum, formatInteger } from '../xml.mjs';
import { scaleLogBlocks } from '../stats.mjs';

export const STATS_SIZE = { width: 630, height: 326 };

export function renderStatsCard({ config, data, theme, fontCss }) {
  const { width, height } = STATS_SIZE;
  const cycle = config.visual.animationCycleSec ?? 12;
  const s = data.stats ?? {};

  const metrics = [
    { key: 'commits', label: 'Commits', value: s.commits },
    { key: 'prs', label: 'PRs', value: s.pullRequests },
    { key: 'issues', label: 'Issues', value: s.issues },
    { key: 'stars', label: 'Stars', value: s.stars },
    { key: 'repos', label: 'Repos', value: s.repositories },
  ];

  const numericValues = metrics.map((m) => Number(m.value ?? 0)).filter((v) => Number.isFinite(v) && v > 0);
  const maxValue = numericValues.length > 0 ? Math.max(...numericValues) : 1;

  const maxBlocks = 10;
  const blockW = 48;
  const blockH = 11;
  const blockGap = 4;
  const colW = 104;
  const gapX = 11;
  const totalW = metrics.length * colW + (metrics.length - 1) * gapX; // 564
  const startX = Math.round((width - totalW) / 2); // 33
  const baseY = 258; // bottom of lowest block

  const blockStyles = [];
  const towersSvg = metrics
    .map((m, colIdx) => {
      const cx = startX + colIdx * (colW + gapX) + colW / 2;
      const bx = cx - blockW / 2;
      const litCount = data.isUnavailable ? 0 : scaleLogBlocks(m.value, maxValue, maxBlocks);

      const blocks = [];
      for (let b = 0; b < maxBlocks; b += 1) {
        const y = baseY - (b + 1) * (blockH + blockGap);
        if (b < litCount) {
          const shadeIdx = Math.min(6, Math.max(1, Math.round((b / (maxBlocks - 1)) * 5) + 1));
          const fill = theme.shades[shadeIdx];
          const delay = fmtNum(2 + colIdx * 2.4 + b * 1.1, 1);
          const end = fmtNum(delay * 1 + 6, 1);
          const cls = `st-${colIdx}-${b}`;
          blockStyles.push(`
            @keyframes stRise_${colIdx}_${b} {
              0%, ${delay}% { opacity: 0.08; transform: translateY(4px); }
              ${end}%, 88% { opacity: 1; transform: translateY(0); }
              95%, 100% { opacity: 0.08; transform: translateY(4px); }
            }
            .${cls} {
              animation: stRise_${colIdx}_${b} ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
            }
          `);
          blocks.push(
            `<rect class="${cls} anim-done" x="${fmtNum(bx, 1)}" y="${y}" width="${blockW}" height="${blockH}" rx="3" fill="${fill}"/>`,
          );
        } else {
          blocks.push(
            `<rect x="${fmtNum(bx, 1)}" y="${y}" width="${blockW}" height="${blockH}" rx="3" fill="${theme.cellEmpty}" stroke="${theme.borderSubtle}" stroke-width="0.6"/>`,
          );
        }
      }

      const valY = baseY - maxBlocks * (blockH + blockGap) - 12;
      const valCls = `st-val-${colIdx}`;
      const valStart = fmtNum(3 + colIdx * 2.4, 1);
      const valEnd = fmtNum(valStart * 1 + 7, 1);
      blockStyles.push(`
        @keyframes stVal_${colIdx} {
          0%, ${valStart}% { opacity: 0; transform: translateY(4px); }
          ${valEnd}%, 88% { opacity: 1; transform: translateY(0); }
          95%, 100% { opacity: 0; transform: translateY(0); }
        }
        .${valCls} {
          animation: stVal_${colIdx} ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
      `);

      return `<g>
        <text class="${valCls} anim-done t-primary" x="${fmtNum(cx, 1)}" y="${valY}" font-size="16" font-weight="700" text-anchor="middle">${escapeXml(formatInteger(m.value))}</text>
        ${blocks.join('')}
        <text x="${fmtNum(cx, 1)}" y="${baseY + 20}" font-size="11.5" font-weight="600" text-anchor="middle" class="t-secondary">${escapeXml(m.label)}</text>
      </g>`;
    })
    .join('');

  const followersText =
    s.followers !== null && s.followers !== undefined
      ? `${formatInteger(s.followers)} followers  ·  log-scaled towers`
      : 'log-scaled towers';

  const statusBadge = renderDataStatusBadge({
    x: width - 134,
    y: 21,
    data,
    theme,
    width: 106,
  });

  const body = `
    <g transform="translate(28, 35)">
      <rect x="0" y="-10" width="10" height="10" rx="2" fill="${theme.accent}"/>
      <text x="18" y="0" font-size="13.5" font-weight="700" class="t-primary">GitHub Statistics</text>
    </g>
    ${statusBadge}
    <line x1="28" y1="52" x2="${width - 28}" y2="52" stroke="${theme.borderSubtle}" stroke-width="1"/>
    ${towersSvg}
    <line x1="28" y1="288" x2="${width - 28}" y2="288" stroke="${theme.borderSubtle}" stroke-width="1"/>
    <text x="28" y="308" font-size="10.5" class="t-muted">${escapeXml(data.isSample ? 'Sample preview · set GITHUB_TOKEN for live data' : data.isUnavailable ? 'Live statistics unavailable' : `Public repos · 12m commits`)}</text>
    <text x="${width - 28}" y="308" font-size="10.5" text-anchor="end" class="t-muted">${escapeXml(followersText)}</text>
  `;

  return wrapSvg({
    width,
    height,
    title: `GitHub Statistics — ${config.profile.username}`,
    description: metrics.map((m) => `${m.label}: ${formatInteger(m.value)}`).join(', '),
    fontCss,
    theme,
    styles: blockStyles.join(''),
    body,
  });
}
