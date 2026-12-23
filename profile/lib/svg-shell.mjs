import { escapeXml } from './xml.mjs';

/**
 * Wraps card contents inside a self-contained, GitHub-safe SVG document with
 * embedded subsetted JetBrains Mono, strict reduced-motion fallback, and zero JS.
 */
export function wrapSvg({
  width,
  height,
  title,
  description,
  fontCss,
  theme,
  styles,
  defs = '',
  body,
  radius = 16,
  showFrame = true,
  cardFill,
}) {
  const frameRect = showFrame
    ? `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="${radius}" fill="${cardFill ?? theme.card}" stroke="${theme.border}" stroke-width="1"/>`
    : '';

  const baseCss = `
    text, tspan {
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      text-rendering: geometricPrecision;
    }
    .t-primary { fill: ${theme.textPrimary}; }
    .t-secondary { fill: ${theme.textSecondary}; }
    .t-accent { fill: ${theme.accentText}; }
    .t-muted { fill: ${theme.textSecondary}; opacity: 0.82; }
    .card-bg { fill: ${theme.card}; }
    /* Honors OS/browser Reduced Motion (e.g. Windows MinAnimate=0 / Animation effects OFF). */
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
      }
      .anim-done {
        opacity: 1 !important;
        transform: none !important;
        stroke-dashoffset: 0 !important;
      }
      .anim-hide-static {
        opacity: 0 !important;
      }
    }
  `;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">
  <title>${escapeXml(title)}</title>
  <desc>${escapeXml(description ?? title)}</desc>
  <defs>${defs}</defs>
  <style>${fontCss}${baseCss}${styles}</style>
  ${frameRect}
  ${body}
</svg>\n`;
}

export function renderDataStatusBadge({ x, y, data, theme, width = 104 }) {
  if (!data?.isSample && !data?.isUnavailable) {
    return '';
  }
  const label = data.isUnavailable ? 'UNAVAILABLE' : 'SAMPLE DATA';
  const stroke = data.isUnavailable ? theme.border : theme.badgeSampleBorder;
  const fill = data.isUnavailable ? theme.pillBg : theme.badgeSampleBg;
  const textColor = data.isUnavailable ? theme.textSecondary : theme.warning;
  return `<g transform="translate(${x}, ${y})">
    <rect x="0" y="0" width="${width}" height="20" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="1"/>
    <text x="${width / 2}" y="13.5" font-size="9.5" font-weight="600" text-anchor="middle" letter-spacing="0.06em" fill="${textColor}">${label}</text>
  </g>`;
}
