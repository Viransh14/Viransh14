/**
 * Scales a non-negative metric onto 0..maxBlocks using logarithmic scaling so both
 * small and large values remain visually meaningful while never hiding non-zero values.
 */
export function scaleLogBlocks(value, maxValue, maxBlocks = 10) {
  const v = Number(value ?? 0);
  const m = Number(maxValue ?? 0);
  if (!Number.isFinite(v) || v <= 0) return 0;
  if (!Number.isFinite(m) || m <= 0) return 1;
  const scaled = (Math.log10(v + 1) / Math.log10(m + 1)) * maxBlocks;
  return Math.max(1, Math.min(maxBlocks, Math.round(scaled)));
}

/**
 * Largest-remainder rounding so a set of language byte sizes always sums to
 * EXACTLY `totalSquares` (100 for the 10x10 grid).
 */
export function computeLanguageGrid(languages, maxNamed = 6, totalSquares = 100) {
  const valid = (languages ?? [])
    .filter((l) => l && typeof l.name === 'string' && Number(l.bytes) > 0)
    .sort((a, b) => Number(b.bytes) - Number(a.bytes) || a.name.localeCompare(b.name));

  const totalBytes = valid.reduce((sum, l) => sum + Number(l.bytes), 0);
  if (totalBytes <= 0 || valid.length === 0) {
    return {
      items: [],
      totalBytes: 0,
      totalSquares: 0,
      cells: [],
    };
  }

  const head = valid.slice(0, maxNamed);
  const tail = valid.slice(maxNamed);
  const otherBytes = tail.reduce((sum, l) => sum + Number(l.bytes), 0);
  const buckets = otherBytes > 0 ? [...head, { name: 'Other', bytes: otherBytes, isOther: true }] : head;

  const exactEntries = buckets.map((b, index) => {
    const exactPct = (Number(b.bytes) / totalBytes) * totalSquares;
    const floorVal = Math.floor(exactPct);
    return {
      index,
      name: b.name,
      bytes: Number(b.bytes),
      isOther: Boolean(b.isOther),
      exactPct,
      squares: floorVal,
      remainder: exactPct - floorVal,
    };
  });

  let remainderSquares = totalSquares - exactEntries.reduce((sum, e) => sum + e.squares, 0);
  const byRemainder = [...exactEntries].sort(
    (a, b) => b.remainder - a.remainder || b.bytes - a.bytes || a.name.localeCompare(b.name),
  );

  let cursor = 0;
  while (remainderSquares > 0 && byRemainder.length > 0) {
    byRemainder[cursor % byRemainder.length].squares += 1;
    remainderSquares -= 1;
    cursor += 1;
  }

  const items = exactEntries.map((e) => ({
    name: e.name,
    bytes: e.bytes,
    isOther: e.isOther,
    squares: e.squares,
    percentage: Number(((e.bytes / totalBytes) * 100).toFixed(1)),
  }));

  const cells = [];
  items.forEach((item, colorIndex) => {
    for (let i = 0; i < item.squares; i += 1) {
      cells.push({ name: item.name, colorIndex });
    }
  });

  return {
    items,
    totalBytes,
    totalSquares: cells.length,
    cells,
  };
}

function parseIsoDayUtc(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function addDaysIso(dateStr, delta) {
  const ms = parseIsoDayUtc(dateStr) + delta * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Computes total contributions, current streak, and longest streak from GitHub
 * contributionCalendar weeks. Handles timezone-aware `todayStr` and incomplete
 * current day (today with 0 contributions does not break yesterday's streak).
 */
export function computeStreaks(calendar, todayStr) {
  const weeks = calendar?.weeks ?? [];
  const dayMap = new Map();

  for (const week of weeks) {
    for (const day of week?.contributionDays ?? []) {
      if (!day?.date) continue;
      if (todayStr && day.date > todayStr) continue;
      dayMap.set(day.date, Number(day.contributionCount ?? 0));
    }
  }

  const dates = [...dayMap.keys()].sort();
  if (dates.length === 0) {
    return {
      total: 0,
      currentStreak: { length: 0, start: null, end: null },
      longestStreak: { length: 0, start: null, end: null },
      longestDates: new Set(),
      days: [],
    };
  }

  const total =
    calendar?.totalContributions !== null && calendar?.totalContributions !== undefined
      ? Number(calendar.totalContributions)
      : [...dayMap.values()].reduce((sum, c) => sum + c, 0);

  let longestLen = 0;
  let longestStart = null;
  let longestEnd = null;
  let runLen = 0;
  let runStart = null;
  let prevDate = null;

  for (const date of dates) {
    const count = dayMap.get(date) ?? 0;
    const isConsecutive = prevDate !== null && addDaysIso(prevDate, 1) === date;

    if (count > 0) {
      if (isConsecutive && runLen > 0) {
        runLen += 1;
      } else {
        runLen = 1;
        runStart = date;
      }
      if (runLen > longestLen) {
        longestLen = runLen;
        longestStart = runStart;
        longestEnd = date;
      }
    } else {
      runLen = 0;
      runStart = null;
    }
    prevDate = date;
  }

  const longestDates = new Set();
  if (longestLen > 0 && longestStart && longestEnd) {
    let cursor = longestStart;
    while (cursor <= longestEnd) {
      longestDates.add(cursor);
      cursor = addDaysIso(cursor, 1);
    }
  }

  // Current streak: anchor to todayStr when supplied so stale calendars do not report old runs as active.
  const latest = todayStr || dates[dates.length - 1];
  let anchor = latest;
  if ((dayMap.get(anchor) ?? 0) === 0) {
    const yesterday = addDaysIso(anchor, -1);
    if ((dayMap.get(yesterday) ?? 0) > 0) {
      anchor = yesterday;
    } else {
      anchor = null;
    }
  }

  let currentLen = 0;
  let currentStart = null;
  let currentEnd = anchor;
  if (anchor) {
    let cursor = anchor;
    while ((dayMap.get(cursor) ?? 0) > 0) {
      currentLen += 1;
      currentStart = cursor;
      cursor = addDaysIso(cursor, -1);
    }
  }

  return {
    total,
    currentStreak: {
      length: currentLen,
      start: currentStart,
      end: currentLen > 0 ? currentEnd : null,
    },
    longestStreak: {
      length: longestLen,
      start: longestStart,
      end: longestEnd,
    },
    longestDates,
    days: dates.map((date) => ({ date, count: dayMap.get(date) ?? 0 })),
  };
}
