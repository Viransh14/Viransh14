import { wrapSvg } from '../svg-shell.mjs';
import { escapeXml, fmtNum } from '../xml.mjs';

export const FOOTER_SIZE = { width: 1280, height: 132 };

export function renderFooterCard({ config, theme, fontCss }) {
  const { width, height } = FOOTER_SIZE;
  const cycle = config.visual.animationCycleSec ?? 12;

  const blockCount = 40;
  const blockW = 24;
  const blockH = 14;
  const blockGap = 6;
  const totalBarW = blockCount * blockW + (blockCount - 1) * blockGap; // 1194
  const startX = Math.round((width - totalBarW) / 2); // 43
  const barY = 58;

  const blocks = [];
  let blockStyles = '';

  for (let i = 0; i < blockCount; i += 1) {
    const x = startX + i * (blockW + blockGap);
    const shadeIdx = Math.min(6, Math.max(2, Math.round((i / (blockCount - 1)) * 4) + 2));
    const fill = theme.shades[shadeIdx];
    const start = fmtNum(6 + i * 0.72, 2);
    const end = fmtNum(start * 1 + 3.5, 2);
    blockStyles += `
      @keyframes ftSq${i} {
        0%, ${start}% { opacity: 0.08; transform: scale(0.86); }
        ${end}%, 88% { opacity: 1; transform: scale(1); }
        95%, 100% { opacity: 0.08; transform: scale(0.86); }
      }
      .ft-sq-${i} {
        transform-box: fill-box;
        transform-origin: center;
        animation: ftSq${i} ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
      }
    `;
    blocks.push(
      `<rect x="${x}" y="${barY}" width="${blockW}" height="${blockH}" rx="3" fill="${theme.cellEmpty}" stroke="${theme.borderSubtle}" stroke-width="0.6"/>`,
      `<rect class="ft-sq-${i} anim-done" x="${x}" y="${barY}" width="${blockW}" height="${blockH}" rx="3" fill="${fill}"/>`,
    );
  }

  const styles = `
    ${blockStyles}
    @keyframes ftCmd {
      0%, 1% { opacity: 0; }
      7%, 88% { opacity: 1; }
      95%, 100% { opacity: 0; }
    }
    .ft-cmd {
      animation: ftCmd ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes ftDone {
      0%, 38% { opacity: 0; transform: translateY(4px); }
      45%, 88% { opacity: 1; transform: translateY(0); }
      95%, 100% { opacity: 0; transform: translateY(0); }
    }
    .ft-done {
      animation: ftDone ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
    @keyframes ftCursor {
      0%, 49% { opacity: 1; }
      50%, 100% { opacity: 0.15; }
    }
    .ft-cursor {
      animation: ftCursor 1.1s steps(1, end) infinite;
    }
  `;

  const body = `
    <g transform="translate(40, 35)">
      <text x="0" y="0" font-size="13.5" font-weight="700" class="t-accent">$</text>
      <text class="ft-cmd anim-done t-primary" x="18" y="0" font-size="13.5" font-weight="600">git push origin main</text>
      <rect class="ft-cursor anim-hide-static" x="192" y="-12" width="8" height="15" rx="1.5" fill="${theme.accent}"/>
      <text x="${width - 80}" y="0" font-size="11" text-anchor="end" class="t-muted">${escapeXml(`${config.profile.username} · branch main`)}</text>
    </g>

    ${blocks.join('')}

    <g class="ft-done anim-done">
      <text x="40" y="103" font-size="13" font-weight="600" fill="${theme.success}">✓ Everything up-to-date.</text>
      <text x="${width - 40}" y="103" font-size="11" text-anchor="end" class="t-muted">${escapeXml(config.profile.tagline)}</text>
    </g>
  `;

  return wrapSvg({
    width,
    height,
    title: 'Terminal Footer — git push origin main',
    description: 'Animated terminal pushing to origin main and completing with Everything up-to-date.',
    fontCss,
    theme,
    styles,
    body,
  });
}
