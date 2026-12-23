import { wrapSvg } from '../svg-shell.mjs';
import { escapeXml, fmtNum } from '../xml.mjs';
import { layoutPixelText } from '../pixel-font.mjs';

export const HEADER_SIZE = { width: 1280, height: 420 };

export function renderHeaderCard({ config, theme, portrait, fontCss }) {
  const { width, height } = HEADER_SIZE;
  const { profile, visual } = config;
  const cycle = visual.animationCycleSec ?? 12;

  // 1. Portrait 40x40 rounded pixel-art grid on the left.
  const cellSize = 7;
  const cellGap = 1;
  const pitch = cellSize + cellGap;
  const gridPx = portrait.width * pitch - cellGap; // 40 * 8 - 1 = 319
  const framePad = 14;
  const frameX = 44;
  const frameY = Math.round((height - (gridPx + framePad * 2)) / 2); // 36
  const portraitX = frameX + framePad;
  const portraitY = frameY + framePad;

  // Group cells by shade index for compact SVG output and clean staggered reveal bands.
  const bandRects = [];
  const bands = 10;
  for (let b = 0; b < bands; b += 1) {
    bandRects.push([]);
  }

  for (const cell of portrait.cells) {
    if (cell.isBg) continue;
    // In dark mode, brighter face planes map to brighter electric blue (shades[6]).
    // In light mode, darker features (hair, eyes, mustache) map to deepest blue (shades[6]).
    const colorIdx = theme.name === 'dark' ? cell.shade : 6 - cell.shade;
    const fill = theme.shades[Math.max(0, Math.min(6, colorIdx))];
    const x = portraitX + cell.x * pitch;
    const y = portraitY + cell.y * pitch;
    // Radial/diagonal wave from top-left to bottom-right into 10 lightweight CSS bands.
    const diag = (cell.x + cell.y) / (portrait.width + portrait.height - 2);
    const band = Math.min(bands - 1, Math.floor(diag * bands));
    bandRects[band].push(`<rect x="${x}" y="${y}" width="${cellSize}" height="${cellSize}" rx="1.6" fill="${fill}"/>`);
  }

  const portraitSvg = bandRects
    .map(
      (rects, idx) =>
        `<g class="p-band p-band-${idx} anim-done">${rects.join('')}</g>`,
    )
    .join('');

  // 2. VIRANSH in 5x7 pixel font on the right.
  const rightX = 434;
  const wordLayout = layoutPixelText(profile.headerName, 1);
  const wCell = 15;
  const wGap = 3.5;
  const wPitch = wCell + wGap;
  const wordW = wordLayout.cols * wPitch - wGap;
  const wordH = wordLayout.rows * wPitch - wGap;
  const wordX = rightX;
  const wordY = 92;

  // Base contribution-style grid underneath VIRANSH.
  const bgGrid = [];
  for (let r = 0; r < wordLayout.rows; r += 1) {
    for (let c = 0; c < wordLayout.cols; c += 1) {
      const gx = wordX + c * wPitch;
      const gy = wordY + r * wPitch;
      bgGrid.push(
        `<rect x="${fmtNum(gx, 1)}" y="${fmtNum(gy, 1)}" width="${wCell}" height="${wCell}" rx="3.2" fill="${theme.cellEmpty}" stroke="${theme.borderSubtle}" stroke-width="0.6" opacity="0.72"/>`,
      );
    }
  }

  // Group lit name pixels by character index so letters sweep in cleanly left-to-right.
  const charGroups = new Map();
  for (const px of wordLayout.pixels) {
    if (!charGroups.has(px.charIndex)) {
      charGroups.set(px.charIndex, []);
    }
    const gx = wordX + px.col * wPitch;
    const gy = wordY + px.row * wPitch;
    // Slight vertical luminance modulation inside letters for refined depth.
    const fill = px.row <= 2 ? theme.shades[6] : px.row <= 4 ? theme.shades[5] : theme.shades[4];
    const lightFill = px.row <= 2 ? theme.shades[5] : px.row <= 4 ? theme.shades[6] : theme.shades[4];
    const color = theme.name === 'dark' ? fill : lightFill;
    charGroups
      .get(px.charIndex)
      .push(`<rect x="${fmtNum(gx, 1)}" y="${fmtNum(gy, 1)}" width="${wCell}" height="${wCell}" rx="3.2" fill="${color}"/>`);
  }

  const nameSvg = [...charGroups.entries()]
    .map(
      ([charIdx, rects]) =>
        `<g class="n-char n-char-${charIdx} anim-done">${rects.join('')}</g>`,
    )
    .join('');

  // Subtle diagonal light sweep clipped over the VIRANSH pixel field.
  const sweepId = `hdr-sweep-${theme.name}`;
  const sweepGradId = `hdr-sweep-grad-${theme.name}`;
  const defs = `
    <clipPath id="${sweepId}">
      <rect x="${wordX - 8}" y="${wordY - 8}" width="${fmtNum(wordW + 16, 1)}" height="${fmtNum(wordH + 16, 1)}" rx="6"/>
    </clipPath>
    <linearGradient id="${sweepGradId}" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${theme.sweepColor}" stop-opacity="0"/>
      <stop offset="50%" stop-color="${theme.sweepColor}" stop-opacity="${theme.name === 'dark' ? '0.26' : '0.22'}"/>
      <stop offset="100%" stop-color="${theme.sweepColor}" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="portrait-clip-${theme.name}">
      <rect x="${portraitX - 2}" y="${portraitY - 2}" width="${gridPx + 4}" height="${gridPx + 4}" rx="8"/>
    </clipPath>
  `;

  // Generate synchronized 12s keyframes for portrait bands and name letters.
  const bandStyles = bandRects
    .map((_, idx) => {
      const start = fmtNum(1 + idx * 1.1, 1);
      const end = fmtNum(start * 1 + 9, 1);
      return `
        @keyframes pReveal${idx} {
          0%, ${start}% { opacity: 0.10; transform: scale(0.985); }
          ${end}%, 88% { opacity: 1; transform: scale(1); }
          95%, 100% { opacity: 0.10; transform: scale(0.985); }
        }
        .p-band-${idx} {
          transform-box: fill-box;
          transform-origin: center;
          animation: pReveal${idx} ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
      `;
    })
    .join('');

  const charStyles = [...charGroups.keys()]
    .map((idx) => {
      const start = fmtNum(6 + idx * 2.2, 1);
      const end = fmtNum(start * 1 + 8, 1);
      return `
        @keyframes nReveal${idx} {
          0%, ${start}% { opacity: 0; transform: translateY(5px); }
          ${end}%, 88% { opacity: 1; transform: translateY(0); }
          95%, 100% { opacity: 0; transform: translateY(0); }
        }
        .n-char-${idx} {
          animation: nReveal${idx} ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
      `;
    })
    .join('');

  const styles = `
    ${bandStyles}
    ${charStyles}
    @keyframes hdrSweep {
      0%, 30% { transform: translateX(-260px); opacity: 0; }
      34% { opacity: 1; }
      52% { transform: translateX(${fmtNum(wordW + 180, 0)}px); opacity: 1; }
      56%, 100% { transform: translateX(${fmtNum(wordW + 180, 0)}px); opacity: 0; }
    }
    .hdr-sweep-bar {
      animation: hdrSweep ${cycle}s cubic-bezier(0.25, 1, 0.5, 1) infinite;
    }
    @keyframes hdrMetaFade {
      0%, 14% { opacity: 0; transform: translateY(6px); }
      24%, 88% { opacity: 1; transform: translateY(0); }
      95%, 100% { opacity: 0; transform: translateY(0); }
    }
    .hdr-meta {
      animation: hdrMetaFade ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes hdrCursor {
      0%, 49% { opacity: 1; }
      50%, 100% { opacity: 0.15; }
    }
    .hdr-cursor {
      animation: hdrCursor 1.1s steps(1, end) infinite;
    }
  `;

  // Compact interest tags on bottom line (single tidy row, zero clutter).
  const interestSummary = profile.interests.slice(0, 6).join('  ·  ');

  // Measure tagline approximate cursor offset for JetBrains Mono 14.5px (~8.7px per char).
  const taglineText = `> ${profile.tagline}`;
  const cursorX = rightX + Math.round(taglineText.length * 8.75) + 4;

  const body = `
    <!-- Portrait panel -->
    <rect x="${frameX}" y="${frameY}" width="${gridPx + framePad * 2}" height="${gridPx + framePad * 2}" rx="12" fill="${theme.background}" stroke="${theme.border}" stroke-width="1"/>
    <g clip-path="url(#portrait-clip-${theme.name})">
      ${portraitSvg}
    </g>
    <!-- Subtle pixel-frame corner markers -->
    <rect x="${frameX + 8}" y="${frameY + 8}" width="4" height="4" rx="1" fill="${theme.accent}"/>
    <rect x="${frameX + gridPx + framePad * 2 - 12}" y="${frameY + 8}" width="4" height="4" rx="1" fill="${theme.shades[2]}"/>
    <rect x="${frameX + 8}" y="${frameY + gridPx + framePad * 2 - 12}" width="4" height="4" rx="1" fill="${theme.shades[2]}"/>
    <rect x="${frameX + gridPx + framePad * 2 - 12}" y="${frameY + gridPx + framePad * 2 - 12}" width="4" height="4" rx="1" fill="${theme.accent}"/>

    <!-- Top terminal eyebrow -->
    <g class="hdr-meta anim-done">
      <rect x="${rightX}" y="53" width="8" height="8" rx="2" fill="${theme.accent}"/>
      <text x="${rightX + 16}" y="61" font-size="11.5" font-weight="600" letter-spacing="0.06em" class="t-secondary">${escapeXml(`WHOAMI  ·  ${profile.username.toUpperCase()}  ·  ${profile.location.toUpperCase()}`)}</text>
      <text x="${width - 48}" y="61" font-size="11" text-anchor="end" class="t-muted">${wordLayout.cols}×7 grid</text>
    </g>

    <!-- 5x7 Pixel-font name reveal -->
    <g>
      ${bgGrid.join('')}
      ${nameSvg}
      <g clip-path="url(#${sweepId})">
        <g class="hdr-sweep-bar anim-hide-static">
          <polygon points="${wordX - 40},${wordY - 14} ${wordX + 90},${wordY - 14} ${wordX + 40},${fmtNum(wordY + wordH + 14, 1)} ${wordX - 90},${fmtNum(wordY + wordH + 14, 1)}" fill="url(#${sweepGradId})"/>
        </g>
      </g>
    </g>

    <!-- Divider -->
    <line x1="${rightX}" y1="242" x2="${width - 48}" y2="242" stroke="${theme.borderSubtle}" stroke-width="1"/>

    <!-- Role, education & tagline -->
    <g class="hdr-meta anim-done">
      <text x="${rightX}" y="276" font-size="22" font-weight="700" class="t-primary">${escapeXml(profile.role)}</text>
      <text x="${rightX}" y="303" font-size="13.5" font-weight="400" class="t-secondary">${escapeXml(profile.education)}</text>
      <text x="${rightX}" y="336" font-size="14.5" font-weight="600" class="t-accent">${escapeXml(taglineText)}</text>
      <rect class="hdr-cursor anim-hide-static" x="${Math.min(width - 60, cursorX)}" y="323" width="8" height="15" rx="1.5" fill="${theme.accent}"/>

      <line x1="${rightX}" y1="358" x2="${width - 48}" y2="358" stroke="${theme.borderSubtle}" stroke-width="1"/>
      <text x="${rightX}" y="379" font-size="11" font-weight="400" letter-spacing="0.02em" class="t-muted">${escapeXml(interestSummary)}</text>
    </g>
  `;

  return wrapSvg({
    width,
    height,
    title: `${profile.fullName} — ${profile.role}`,
    description: `${profile.headerName}: ${profile.role}. ${profile.education}. ${profile.tagline}`,
    fontCss,
    theme,
    styles,
    defs,
    body,
  });
}
