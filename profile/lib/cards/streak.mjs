import { wrapSvg, renderDataStatusBadge } from '../svg-shell.mjs';
import { escapeXml, fmtNum, formatInteger } from '../xml.mjs';
import { computeStreaks } from '../stats.mjs';

export const STREAK_SIZE = { width: 1280, height: 300 };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatShortRange(start, end) {
  if (!start || !end) return '—';
  const fmt = (iso) => {
    const [, m, d] = iso.split('-').map(Number);
    return `${MONTHS[m - 1]} ${d}`;
  };
  return start === end ? fmt(start) : `${fmt(start)} – ${fmt(end)}`;
}

function getContribLevel(count, maxCount) {
  if (!count || count <= 0) return 0;
  if (maxCount <= 1) return 2;
  const ratio = count / maxCount;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.50) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

export function renderStreakCard({ config, data, theme, fontCss }) {
  const { width, height } = STREAK_SIZE;
  const cycle = config.visual.animationCycleSec ?? 12;
  const streaks = computeStreaks(data.calendar, data.today);
  const weeks = (data.calendar?.weeks ?? []).slice(-53);

  const cellSize = 15.5;
  const cellGap = 4.5;
  const pitch = cellSize + cellGap; // 20
  const calWidth = 53 * pitch - cellGap; // 1055.5
  const calX = Math.round((width - calWidth) / 2) + 22; // centered with room for day labels
  const calY = 104;

  // Compute max count for balanced ramp buckets.
  let maxCount = 0;
  for (const w of weeks) {
    for (const d of w?.contributionDays ?? []) {
      if (d?.contributionCount > maxCount) maxCount = d.contributionCount;
    }
  }

  const startWeekOffset = Math.max(0, 53 - weeks.length);

  // Month labels placed on first week of each new month with min gap to prevent overlap.
  const monthLabels = [];
  let lastMonth = -1;
  let lastLabelX = -100;
  weeks.forEach((week, wIdx) => {
    const firstDay = week?.contributionDays?.[0];
    if (!firstDay?.date) return;
    const monthIdx = Number(firstDay.date.slice(5, 7)) - 1;
    const x = calX + (wIdx + startWeekOffset) * pitch;
    if (monthIdx !== lastMonth && x - lastLabelX >= 42) {
      monthLabels.push(`<text x="${fmtNum(x, 1)}" y="${calY - 10}" font-size="10.5" class="t-muted">${MONTHS[monthIdx]}</text>`);
      lastLabelX = x;
      lastMonth = monthIdx;
    }
  });

  // Sort longest streak dates chronologically for sequential highlight sweep.
  const longestOrdered = [...streaks.longestDates].sort();
  const longestIndexMap = new Map(longestOrdered.map((d, idx) => [d, idx]));
  const longestTotal = Math.max(1, longestOrdered.length);

  const dayRects = [];
  const streakRings = [];
  let todayRing = '';

  weeks.forEach((week, wIdx) => {
    const x = calX + (wIdx + startWeekOffset) * pitch;
    for (const day of week?.contributionDays ?? []) {
      if (!day?.date) continue;
      if (data.today && day.date > data.today) continue;
      const row = Number(day.weekday ?? 0);
      const y = calY + row * pitch;
      const count = Number(day.contributionCount ?? 0);
      const level = getContribLevel(count, maxCount);
      const fill = theme.contrib[level];
      dayRects.push(
        `<rect x="${fmtNum(x, 1)}" y="${fmtNum(y, 1)}" width="${cellSize}" height="${cellSize}" rx="3.2" fill="${fill}"/>`,
      );

      if (longestIndexMap.has(day.date)) {
        const orderIdx = longestIndexMap.get(day.date);
        // Bin into at most 16 CSS groups so SVG stays tiny and snappy.
        const step = Math.min(15, Math.floor((orderIdx / longestTotal) * 16));
        streakRings.push(
          `<rect class="sk-ring sk-step-${step} anim-done" x="${fmtNum(x - 1, 1)}" y="${fmtNum(y - 1, 1)}" width="${fmtNum(cellSize + 2, 1)}" height="${fmtNum(cellSize + 2, 1)}" rx="3.8" fill="none" stroke="${theme.highlightRing}" stroke-width="1.8"/>`,
        );
      }

      if (data.today && day.date === data.today && count === 0 && streaks.currentStreak.length > 0) {
        todayRing = `<rect x="${fmtNum(x, 1)}" y="${fmtNum(y, 1)}" width="${cellSize}" height="${cellSize}" rx="3.2" fill="none" stroke="${theme.textSecondary}" stroke-width="1.1" stroke-dasharray="2.5 2"/>`;
      }
    }
  });

  // Fallback empty 53x7 grid when unavailable.
  if (weeks.length === 0) {
    for (let c = 0; c < 53; c += 1) {
      for (let r = 0; r < 7; r += 1) {
        const x = calX + c * pitch;
        const y = calY + r * pitch;
        dayRects.push(
          `<rect x="${fmtNum(x, 1)}" y="${fmtNum(y, 1)}" width="${cellSize}" height="${cellSize}" rx="3.2" fill="${theme.cellEmpty}" stroke="${theme.borderSubtle}" stroke-width="0.5"/>`,
        );
      }
    }
  }

  let styles = '';
  for (let s = 0; s < 16; s += 1) {
    const start = fmtNum(6 + s * 1.9, 1);
    const end = fmtNum(start * 1 + 6, 1);
    styles += `
      @keyframes skLight${s} {
        0%, ${start}% { opacity: 0; transform: scale(0.9); }
        ${end}%, 88% { opacity: 1; transform: scale(1); }
        95%, 100% { opacity: 0; transform: scale(0.9); }
      }
      .sk-step-${s} {
        transform-box: fill-box;
        transform-origin: center;
        animation: skLight${s} ${cycle}s cubic-bezier(0.22, 1, 0.36, 1) infinite;
      }
    `;
  }

  // Three compact KPI stat pills at top right.
  const kpis = [
    {
      label: 'TOTAL',
      value: data.isUnavailable ? '—' : formatInteger(streaks.total),
      sub: data.isUnavailable ? 'unavailable' : 'contributions',
      accent: false,
    },
    {
      label: 'CURRENT',
      value: data.isUnavailable ? '—' : `${streaks.currentStreak.length}d`,
      sub: data.isUnavailable ? 'unavailable' : formatShortRange(streaks.currentStreak.start, streaks.currentStreak.end),
      accent: false,
    },
    {
      label: 'LONGEST',
      value: data.isUnavailable ? '—' : `${streaks.longestStreak.length}d`,
      sub: data.isUnavailable ? 'unavailable' : formatShortRange(streaks.longestStreak.start, streaks.longestStreak.end),
      accent: true,
    },
  ];

  const kpiSvg = kpis
    .map((k, idx) => {
      const boxW = 166;
      const boxX = width - 36 - (kpis.length - idx) * boxW - (kpis.length - 1 - idx) * 10;
      const stroke = k.accent ? theme.accent : theme.borderSubtle;
      return `<g transform="translate(${boxX}, 16)">
        <rect width="${boxW}" height="52" rx="10" fill="${theme.background}" stroke="${stroke}" stroke-width="1"/>
        <text x="14" y="19" font-size="9.5" font-weight="600" letter-spacing="0.06em" class="t-muted">${k.label}</text>
        <text x="${boxW - 14}" y="27" font-size="18" font-weight="700" text-anchor="end" fill="${k.accent ? theme.accentText : theme.textPrimary}">${escapeXml(k.value)}</text>
        <text x="14" y="42" font-size="10" class="t-secondary">${escapeXml(k.sub)}</text>
      </g>`;
    })
    .join('');

  const statusBadge = renderDataStatusBadge({
    x: 248,
    y: 32,
    data,
    theme,
    width: 104,
  });

  // Legend swatches bottom right.
  const legendY = calY + 7 * pitch + 24;
  const legendSwatches = theme.contrib
    .map(
      (color, idx) =>
        `<rect x="${width - 148 + idx * 16}" y="${legendY - 10}" width="12" height="12" rx="2.5" fill="${color}"/>`,
    )
    .join('');

  const dayLabels = [
    { row: 1, text: 'Mon' },
    { row: 3, text: 'Wed' },
    { row: 5, text: 'Fri' },
  ]
    .map(
      (d) =>
        `<text x="${calX - 10}" y="${fmtNum(calY + d.row * pitch + 11.5, 1)}" font-size="10" text-anchor="end" class="t-muted">${d.text}</text>`,
    )
    .join('');

  const body = `
    <g transform="translate(36, 46)">
      <rect x="0" y="-10" width="10" height="10" rx="2" fill="${theme.accent}"/>
      <text x="18" y="0" font-size="13.5" font-weight="700" class="t-primary">Contribution Streak</text>
      <text x="18" y="18" font-size="10.5" class="t-muted">Timezone: ${escapeXml(data.timeZone || 'UTC')}</text>
    </g>
    ${statusBadge}
    ${kpiSvg}
    <line x1="36" y1="80" x2="${width - 36}" y2="80" stroke="${theme.borderSubtle}" stroke-width="1"/>
    ${monthLabels.join('')}
    ${dayLabels}
    ${dayRects.join('')}
    ${todayRing}
    ${streakRings.join('')}
    <text x="${calX}" y="${legendY}" font-size="10.5" class="t-muted">
      <tspan fill="${theme.highlightRing}">■</tspan> Highlighted cells indicate longest streak${streaks.currentStreak.length > 0 && data.today ? '  ·  dashed square = incomplete current day' : ''}
    </text>
    <text x="${width - 156}" y="${legendY}" font-size="10.5" text-anchor="end" class="t-muted">Less</text>
    ${legendSwatches}
    <text x="${width - 36}" y="${legendY}" font-size="10.5" text-anchor="end" class="t-muted">More</text>
  `;

  return wrapSvg({
    width,
    height,
    title: `Contribution Streak — ${config.profile.username}`,
    description: `Total: ${streaks.total}, Current streak: ${streaks.currentStreak.length} days, Longest streak: ${streaks.longestStreak.length} days.`,
    fontCss,
    theme,
    styles,
    body,
  });
}
