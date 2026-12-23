import { wrapSvg, renderDataStatusBadge } from '../svg-shell.mjs';
import { escapeXml, fmtNum } from '../xml.mjs';
import { computeLanguageGrid } from '../stats.mjs';

export const LANGUAGES_SIZE = { width: 630, height: 326 };

export function renderLanguagesCard({ config, data, theme, fontCss }) {
  const { width, height } = LANGUAGES_SIZE;
  const cycle = config.visual.animationCycleSec ?? 12;

  const grid = computeLanguageGrid(data.languages, 6, 100);
  const cellSize = 17;
  const cellGap = 3.5;
  const pitch = cellSize + cellGap;
  const gridX = 34;
  const gridY = 74;

  // Build 10x10 grid grouped into diagonal animation waves for smooth, lean CSS.
  const waveGroups = new Map();
  for (let i = 0; i < 100; i += 1) {
    const row = Math.floor(i / 10);
    const col = i % 10;
    const x = gridX + col * pitch;
    const y = gridY + row * pitch;
    const cell = grid.cells[i];
    const fill = cell ? theme.langColors[cell.colorIndex % theme.langColors.length] : theme.cellEmpty;
    const stroke = cell ? 'none' : theme.borderSubtle;
    const wave = Math.floor((row + col) / 2); // 0..9
    if (!waveGroups.has(wave)) waveGroups.set(wave, []);
    waveGroups
      .get(wave)
      .push(`<rect x="${fmtNum(x, 1)}" y="${fmtNum(y, 1)}" width="${cellSize}" height="${cellSize}" rx="3.2" fill="${fill}" stroke="${stroke}" stroke-width="0.6"/>`);
  }

  const waveStyles = [...waveGroups.keys()]
    .map((w) => {
      const start = fmtNum(1 + w * 1.4, 1);
      const end = fmtNum(start * 1 + 8, 1);
      return `
        @keyframes langWave${w} {
          0%, ${start}% { opacity: 0.1; transform: scale(0.92); }
          ${end}%, 88% { opacity: 1; transform: scale(1); }
          95%, 100% { opacity: 0.1; transform: scale(0.92); }
        }
        .lang-wave-${w} {
          transform-box: fill-box;
          transform-origin: center;
          animation: langWave${w} ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
      `;
    })
    .join('');

  const gridSvg = [...waveGroups.entries()]
    .map(([w, rects]) => `<g class="lang-wave-${w} anim-done">${rects.join('')}</g>`)
    .join('');

  // Legend on the right.
  const legendX = 278;
  const legendY = 82;
  const legendRowH = 29;
  const legendWidth = width - legendX - 30;

  let legendSvg = '';
  let legendStyles = '';

  if (grid.items.length === 0) {
    legendSvg = `<text x="${legendX}" y="${legendY + 40}" font-size="12.5" class="t-secondary">Language data unavailable.</text>
      <text x="${legendX}" y="${legendY + 62}" font-size="11" class="t-muted">Provide GITHUB_TOKEN to fetch repo bytes.</text>`;
  } else {
    legendSvg = grid.items
      .map((item, idx) => {
        const y = legendY + idx * legendRowH;
        const fill = theme.langColors[idx % theme.langColors.length];
        const start = fmtNum(5 + idx * 2, 1);
        const end = fmtNum(start * 1 + 8, 1);
        legendStyles += `
          @keyframes langLeg${idx} {
            0%, ${start}% { opacity: 0; transform: translateX(6px); }
            ${end}%, 88% { opacity: 1; transform: translateX(0); }
            95%, 100% { opacity: 0; transform: translateX(0); }
          }
          .lang-leg-${idx} {
            animation: langLeg${idx} ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
          }
        `;
        return `<g transform="translate(${legendX}, ${y})"><g class="lang-leg-${idx} anim-done">
          <rect x="0" y="0" width="12" height="12" rx="3" fill="${fill}"/>
          <text x="22" y="10.5" font-size="12.5" font-weight="600" class="t-primary">${escapeXml(item.name)}</text>
          <text x="${legendWidth - 62}" y="10.5" font-size="12" font-weight="600" text-anchor="end" class="t-secondary">${item.percentage.toFixed(1)}%</text>
          <rect x="${legendWidth - 52}" y="-3" width="52" height="19" rx="9.5" fill="${theme.pillBg}" stroke="${theme.borderSubtle}" stroke-width="1"/>
          <text x="${legendWidth - 26}" y="10" font-size="10" font-weight="600" text-anchor="middle" class="t-accent">${item.squares} sq</text>
        </g></g>`;
      })
      .join('');
  }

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
      <text x="18" y="0" font-size="13.5" font-weight="700" class="t-primary">Languages</text>
    </g>
    ${statusBadge}
    <line x1="28" y1="52" x2="${width - 28}" y2="52" stroke="${theme.borderSubtle}" stroke-width="1"/>
    ${gridSvg}
    ${legendSvg}
    <line x1="28" y1="288" x2="${width - 28}" y2="288" stroke="${theme.borderSubtle}" stroke-width="1"/>
    <text x="28" y="308" font-size="10.5" class="t-muted">10 × 10 grid · 1 square ≈ 1% (${grid.totalSquares} squares)</text>
    <text x="${width - 28}" y="308" font-size="10.5" text-anchor="end" class="t-muted">largest-remainder rounding</text>
  `;

  return wrapSvg({
    width,
    height,
    title: `Top Languages — ${config.profile.username}`,
    description: grid.items.map((i) => `${i.name} ${i.percentage}%`).join(', ') || 'No language data available',
    fontCss,
    theme,
    styles: waveStyles + legendStyles,
    body,
  });
}
