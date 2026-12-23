import { wrapSvg } from '../svg-shell.mjs';
import { escapeXml, fmtNum } from '../xml.mjs';
import { getIcon, resolveIconFill } from '../icons.mjs';

export const TECH_SIZE = { width: 1280, height: 288 };

export function renderTechCard({ config, theme, fontCss }) {
  const { width, height } = TECH_SIZE;
  const items = (config.technologies ?? []).slice(0, 16);
  const cycle = config.visual.animationCycleSec ?? 12;

  const cols = 8;
  const tileW = 136;
  const tileH = 84;
  const gapX = 14;
  const gapY = 14;
  const totalW = cols * tileW + (cols - 1) * gapX; // 1186
  const startX = Math.round((width - totalW) / 2); // 47
  const startY = 74;

  const tileStyles = items
    .map((_, idx) => {
      const start = fmtNum(1 + idx * 1.15, 1);
      const end = fmtNum(start * 1 + 8, 1);
      return `
        @keyframes techTile${idx} {
          0%, ${start}% { opacity: 0; transform: translateY(8px) scale(0.95); }
          ${end}%, 88% { opacity: 1; transform: translateY(0) scale(1); }
          95%, 100% { opacity: 0; transform: translateY(0) scale(1); }
        }
        .tech-tile-${idx} {
          transform-box: fill-box;
          transform-origin: center;
          animation: techTile${idx} ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
      `;
    })
    .join('');

  const tilesSvg = items
    .map((tech, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = startX + col * (tileW + gapX);
      const y = startY + row * (tileH + gapY);

      const icon = getIcon(tech.slug);
      const fill = resolveIconFill(tech.slug, theme, theme.background);
      // Scale 24x24 icon path cleanly to 28x28 centered horizontally.
      const iconScale = 28 / 24;
      const iconX = (tileW - 28) / 2;
      const iconY = 15;

      return `<g transform="translate(${x}, ${y})"><g class="tech-tile-${idx} anim-done">
        <rect width="${tileW}" height="${tileH}" rx="10" fill="${theme.background}" stroke="${theme.border}" stroke-width="1"/>
        <rect x="0" y="0" width="${tileW}" height="3" rx="1.5" fill="${theme.shades[Math.min(5, (idx % 4) + 2)]}" opacity="0.55"/>
        <g transform="translate(${fmtNum(iconX, 1)}, ${iconY}) scale(${fmtNum(iconScale, 3)})">
          <path d="${icon.path}" fill="${fill}"/>
        </g>
        <text x="${tileW / 2}" y="66" font-size="11.5" font-weight="600" text-anchor="middle" class="t-primary">${escapeXml(tech.name)}</text>
      </g></g>`;
    })
    .join('');

  const body = `
    <g transform="translate(36, 36)">
      <rect x="0" y="-10" width="10" height="10" rx="2" fill="${theme.accent}"/>
      <text x="18" y="0" font-size="13.5" font-weight="700" class="t-primary">Technology Stack</text>
      <text x="${width - 72}" y="0" font-size="11" text-anchor="end" class="t-muted">${items.length} technologies  ·  8 × 2</text>
    </g>
    <line x1="36" y1="52" x2="${width - 36}" y2="52" stroke="${theme.borderSubtle}" stroke-width="1"/>
    ${tilesSvg}
  `;

  return wrapSvg({
    width,
    height,
    title: 'Technology Stack — Viransh Jain',
    description: items.map((t) => t.name).join(', '),
    fontCss,
    theme,
    styles: tileStyles,
    body,
  });
}
