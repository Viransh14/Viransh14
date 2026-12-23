import { wrapSvg } from '../svg-shell.mjs';
import { escapeXml, fmtNum, wrapText } from '../xml.mjs';

export const PROJECT_SIZE = { width: 630, height: 194 };

const LANGUAGE_ACCENT_INDEX = {
  TypeScript: 5,
  Python: 4,
  JavaScript: 3,
  Java: 4,
  C: 2,
  'C++': 3,
};

export function renderProjectCard({ config, project, index, theme, fontCss }) {
  const { width, height } = PROJECT_SIZE;
  const cycle = config.visual.animationCycleSec ?? 12;

  const num = String(index + 1).padStart(2, '0');
  const startPct = fmtNum(2 + index * 3, 1);
  const endPct = fmtNum(startPct * 1 + 9, 1);

  const styles = `
    @keyframes projReveal${index} {
      0%, ${startPct}% { opacity: 0.15; transform: translateY(5px); }
      ${endPct}%, 88% { opacity: 1; transform: translateY(0); }
      95%, 100% { opacity: 0.15; transform: translateY(5px); }
    }
    .proj-content-${index} {
      animation: projReveal${index} ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes projBar${index} {
      0%, ${startPct}% { transform: scaleX(0.08); opacity: 0.4; }
      ${endPct}%, 88% { transform: scaleX(1); opacity: 1; }
      95%, 100% { transform: scaleX(0.08); opacity: 0.4; }
    }
    .proj-bar-${index} {
      transform-box: fill-box;
      transform-origin: left center;
      animation: projBar${index} ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
  `;

  const descLines = wrapText(project.description, 58, 2);
  const descSvg = descLines
    .map(
      (line, idx) =>
        `<text x="28" y="${96 + idx * 21}" font-size="13" class="t-secondary">${escapeXml(line)}</text>`,
    )
    .join('');

  // Render tags cleanly right-aligned along bottom row.
  const tags = (project.tags ?? []).slice(0, 3);
  let tagCursor = width - 28;
  const tagSvgs = [];
  for (let t = tags.length - 1; t >= 0; t -= 1) {
    const label = tags[t];
    const tw = Math.max(48, Math.round(label.length * 6.9 + 18));
    tagCursor -= tw;
    tagSvgs.unshift(`<g transform="translate(${tagCursor}, 144)">
      <rect width="${tw}" height="22" rx="11" fill="${theme.pillBg}" stroke="${theme.borderSubtle}" stroke-width="1"/>
      <text x="${tw / 2}" y="14.5" font-size="10.5" font-weight="600" text-anchor="middle" class="t-secondary">${escapeXml(label)}</text>
    </g>`);
    tagCursor -= 8;
  }

  const langColor = theme.shades[LANGUAGE_ACCENT_INDEX[project.language] ?? 4];

  // Minimal repo book/square glyph (clean geometric path).
  const repoIcon = `<g transform="translate(28, 26)">
    <rect x="0" y="0" width="14" height="14" rx="3" fill="${theme.shades[1]}" stroke="${theme.accent}" stroke-width="1.2"/>
    <rect x="4" y="4" width="6" height="6" rx="1.2" fill="${theme.accent}"/>
  </g>`;

  const body = `
    <rect class="proj-bar-${index} anim-done" x="28" y="0" width="84" height="3" rx="1.5" fill="${theme.accent}"/>
    <g class="proj-content-${index} anim-done">
      ${repoIcon}
      <text x="52" y="38" font-size="17" font-weight="700" class="t-primary">${escapeXml(project.title)}</text>
      <text x="28" y="61" font-size="11" class="t-muted">${escapeXml(`${config.profile.username}/${project.repo}`)}</text>
      <text x="${width - 28}" y="38" font-size="11" font-weight="600" text-anchor="end" class="t-accent">${num}  ↗</text>

      <line x1="28" y1="73" x2="${width - 28}" y2="73" stroke="${theme.borderSubtle}" stroke-width="1"/>
      ${descSvg}

      <circle cx="34" cy="155" r="5" fill="${langColor}"/>
      <text x="47" y="159" font-size="12" font-weight="600" class="t-primary">${escapeXml(project.language || 'Code')}</text>
      ${tagSvgs.join('')}
    </g>
  `;

  return wrapSvg({
    width,
    height,
    title: `${project.title} — ${config.profile.username}/${project.repo}`,
    description: project.description,
    fontCss,
    theme,
    styles,
    body,
  });
}
