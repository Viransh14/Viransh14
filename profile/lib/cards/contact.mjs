import { wrapSvg } from '../svg-shell.mjs';
import { escapeXml, fmtNum } from '../xml.mjs';
import { getIcon, resolveIconFill } from '../icons.mjs';

export const CONTACT_SIZE = { width: 310, height: 68 };

export function renderContactCard({ config, item, index, theme, fontCss }) {
  const { width, height } = CONTACT_SIZE;
  const cycle = config.visual.animationCycleSec ?? 12;

  const icon = getIcon(item.icon);
  const fill = resolveIconFill(item.icon, theme, theme.background);
  const displayValue = item.value || item.url.replace(/^https?:\/\//, '').replace(/^mailto:/, '');
  const start = fmtNum(2 + index * 2, 1);

  const styles = `
    @keyframes ctPulse${index} {
      0%, ${start}% { opacity: 0.4; transform: translateY(2px); }
      14%, 88% { opacity: 1; transform: translateY(0); }
      95%, 100% { opacity: 0.4; transform: translateY(2px); }
    }
    .ct-inner-${index} {
      animation: ctPulse${index} ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    }
  `;

  const body = `
    <g class="ct-inner-${index} anim-done">
      <rect x="14" y="14" width="40" height="40" rx="10" fill="${theme.background}" stroke="${theme.border}" stroke-width="1"/>
      <g transform="translate(23, 23) scale(0.917)">
        <path d="${icon.path}" fill="${fill}"/>
      </g>
      <text x="68" y="30" font-size="13.5" font-weight="700" class="t-primary">${escapeXml(item.label)}</text>
      <text x="68" y="48" font-size="11.5" class="t-secondary">${escapeXml(displayValue)}</text>
      <text x="${width - 20}" y="39" font-size="13" font-weight="700" text-anchor="end" class="t-accent">↗</text>
    </g>
  `;

  return wrapSvg({
    width,
    height,
    title: `${item.label} — ${displayValue}`,
    description: `Connect with ${config.profile.fullName} on ${item.label}: ${item.url}`,
    fontCss,
    theme,
    styles,
    body,
    radius: 12,
  });
}
