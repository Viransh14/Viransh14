import { wrapSvg } from '../svg-shell.mjs';
import { escapeXml, fmtNum } from '../xml.mjs';

export const ABOUT_SIZE = { width: 1280, height: 316 };

export function renderAboutCard({ config, theme, fontCss }) {
  const { width, height } = ABOUT_SIZE;
  const entries = config.about ?? [];
  const cycle = config.visual.animationCycleSec ?? 12;

  const mainX = 56;
  const branchX = 88;
  const startY = 92;
  const rowStep = 56;

  // Compute branch path connecting entry 0 -> 1 (branch off to research) -> 2 -> 3.
  const y0 = startY;
  const y1 = startY + rowStep;
  const y2 = startY + rowStep * 2;
  const y3 = startY + rowStep * 3;

  const mainLine = `M ${mainX} ${y0} L ${mainX} ${y3}`;
  const branchCurve = `M ${mainX} ${y0} C ${mainX} ${y0 + 24}, ${branchX} ${y1 - 24}, ${branchX} ${y1} C ${branchX} ${y1 + 24}, ${mainX} ${y2 - 24}, ${mainX} ${y2}`;

  const rowStyles = entries
    .map((_, idx) => {
      const start = fmtNum(4 + idx * 4.5, 1);
      const end = fmtNum(start * 1 + 9, 1);
      return `
        @keyframes aboutRow${idx} {
          0%, ${start}% { opacity: 0; transform: translateX(-8px); }
          ${end}%, 88% { opacity: 1; transform: translateX(0); }
          95%, 100% { opacity: 0; transform: translateX(0); }
        }
        .about-row-${idx} {
          animation: aboutRow${idx} ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
      `;
    })
    .join('');

  const styles = `
    @keyframes aboutDraw {
      0%, 2% { stroke-dashoffset: 100; }
      24%, 88% { stroke-dashoffset: 0; }
      95%, 100% { stroke-dashoffset: 100; }
    }
    .about-line {
      stroke-dasharray: 100 105;
      stroke-dashoffset: 0;
      animation: aboutDraw ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes headPulse {
      0%, 100% { opacity: 0.9; transform: scale(1); }
      50% { opacity: 0.35; transform: scale(1.65); }
    }
    .head-ring {
      transform-box: fill-box;
      transform-origin: center;
      animation: headPulse 2.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    ${rowStyles}
  `;

  const rowsSvg = entries
    .map((entry, idx) => {
      const y = startY + idx * rowStep;
      const isBranch = entry.branch === 'research';
      const cx = isBranch ? branchX : mainX;
      const dotFill = entry.isHead ? theme.accent : isBranch ? theme.shades[4] : theme.card;
      const dotStroke = entry.isHead ? theme.shades[6] : theme.accent;

      // Badge sizing (compact, exact character estimate for JetBrains Mono 11px ~6.7px/char).
      const tagText = entry.tag || '';
      const tagWidth = tagText ? Math.max(54, Math.round(tagText.length * 6.9 + 18)) : 0;
      const hashX = 122;
      const afterHashX = hashX + 74;
      const msgX = tagText ? afterHashX + tagWidth + 12 : afterHashX;

      const badge = tagText
        ? `<g transform="translate(${afterHashX}, ${y - 11})">
            <rect width="${tagWidth}" height="21" rx="6" fill="${entry.isHead ? theme.shades[1] : theme.pillBg}" stroke="${entry.isHead ? theme.accent : theme.border}" stroke-width="1"/>
            <text x="${tagWidth / 2}" y="14" font-size="10.5" font-weight="600" text-anchor="middle" fill="${entry.isHead ? theme.accentText : theme.textSecondary}">${escapeXml(tagText)}</text>
          </g>`
        : '';

      const pulse = entry.isHead
        ? `<circle class="head-ring anim-hide-static" cx="${cx}" cy="${y}" r="6" fill="none" stroke="${theme.accent}" stroke-width="1.5"/>`
        : '';

      return `<g class="about-row-${idx} anim-done">
        ${pulse}
        <circle cx="${cx}" cy="${y}" r="5.5" fill="${dotFill}" stroke="${dotStroke}" stroke-width="2"/>
        <text x="${hashX}" y="${y + 4}" font-size="12.5" font-weight="600" fill="${entry.isHead ? theme.accentText : theme.shades[4]}">${escapeXml(entry.id)}</text>
        ${badge}
        <text x="${msgX}" y="${y + 3}" font-size="13.5" font-weight="${entry.isHead ? 600 : 400}" class="t-primary">${escapeXml(entry.message)}</text>
        <text x="${msgX}" y="${y + 21}" font-size="11" class="t-muted">${escapeXml(entry.detail ?? '')}</text>
      </g>`;
    })
    .join('');

  const body = `
    <!-- Terminal header -->
    <rect x="0.5" y="0.5" width="${width - 1}" height="44" rx="16" fill="${theme.surface}"/>
    <rect x="1" y="28" width="${width - 2}" height="17" fill="${theme.surface}"/>
    <line x1="0" y1="45" x2="${width}" y2="45" stroke="${theme.border}" stroke-width="1"/>

    <circle cx="28" cy="23" r="4.5" fill="${theme.shades[2]}"/>
    <circle cx="44" cy="23" r="4.5" fill="${theme.shades[4]}"/>
    <circle cx="60" cy="23" r="4.5" fill="${theme.accent}"/>
    <text x="82" y="27" font-size="12.5" font-weight="600" class="t-secondary">$ git log --graph --oneline --decorate</text>
    <text x="${width - 32}" y="27" font-size="11" text-anchor="end" class="t-muted">${entries.length} commits · branch main</text>

    <!-- Branch graph lines -->
    <path class="about-line anim-done" pathLength="100" d="${mainLine}" fill="none" stroke="${theme.border}" stroke-width="2.2" stroke-linecap="round"/>
    <path class="about-line anim-done" pathLength="100" d="${branchCurve}" fill="none" stroke="${theme.shades[3]}" stroke-width="2" stroke-linecap="round"/>

    <!-- Log rows -->
    ${rowsSvg}
  `;

  return wrapSvg({
    width,
    height,
    title: 'About Viransh Jain — git log graph',
    description: entries.map((e) => e.message).join(' '),
    fontCss,
    theme,
    styles,
    body,
  });
}
