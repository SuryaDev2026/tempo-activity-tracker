/**
 * Local calendar date arithmetic, midnight/hour interval splitting, and human-friendly duration formatting.
 * Always constructs Date objects in local time (never via Date.parse('YYYY-MM-DD') which uses UTC).
 */

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function pad2(n) {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * Converts a Date or epoch ms timestamp into a local calendar key "YYYY-MM-DD".
 *
 * @param {Date | number} [dateOrMs]
 * @returns {string}
 */
export function toDateKey(dateOrMs = Date.now()) {
  const d = dateOrMs instanceof Date ? dateOrMs : new Date(dateOrMs);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/**
 * Parses a "YYYY-MM-DD" string into a Date at local midnight (00:00:00.000).
 *
 * @param {string} dateKey
 * @returns {Date}
 */
export function parseDateKey(dateKey) {
  const [y, m, d] = String(dateKey).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

/**
 * Shifts a "YYYY-MM-DD" date key by deltaDays in local time.
 *
 * @param {string} dateKey
 * @param {number} deltaDays
 * @returns {string}
 */
export function addDays(dateKey, deltaDays) {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + deltaDays);
  return toDateKey(d);
}

/**
 * Returns an ascending array of N "YYYY-MM-DD" keys ending on endDateKey (inclusive).
 *
 * @param {string} endDateKey
 * @param {number} n
 * @returns {string[]}
 */
export function getLastNDaysKeys(endDateKey, n) {
  const keys = [];
  for (let i = n - 1; i >= 0; i -= 1) {
    keys.push(addDays(endDateKey, -i));
  }
  return keys;
}

/**
 * Returns the Monday-Sunday week range containing anchorDateKey.
 *
 * @param {string} anchorDateKey
 * @returns {{ startKey: string, endKey: string, keys: string[], label: string }}
 */
export function getWeekRange(anchorDateKey) {
  const d = parseDateKey(anchorDateKey);
  const dayOfWeek = d.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMonday);
  const keys = [];
  for (let i = 0; i < 7; i += 1) {
    const cur = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    keys.push(toDateKey(cur));
  }
  const startKey = keys[0];
  const endKey = keys[6];
  const startD = parseDateKey(startKey);
  const endD = parseDateKey(endKey);
  const sameMonth = startD.getMonth() === endD.getMonth() && startD.getFullYear() === endD.getFullYear();
  const label = sameMonth
    ? `${MONTH_SHORT[startD.getMonth()]} ${startD.getDate()}–${endD.getDate()}, ${endD.getFullYear()}`
    : `${MONTH_SHORT[startD.getMonth()]} ${startD.getDate()} – ${MONTH_SHORT[endD.getMonth()]} ${endD.getDate()}, ${endD.getFullYear()}`;

  return { startKey, endKey, keys, label };
}

/**
 * Returns all date keys for the given local calendar year & 0-indexed month.
 *
 * @param {number} year
 * @param {number} monthIndex0
 * @returns {{ year: number, monthIndex0: number, startKey: string, endKey: string, keys: string[], label: string, firstWeekdayMon0: number }}
 */
export function getMonthRange(year, monthIndex0) {
  const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();
  const keys = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    keys.push(toDateKey(new Date(year, monthIndex0, day)));
  }
  const firstDay = new Date(year, monthIndex0, 1).getDay(); // 0=Sun..6=Sat
  const firstWeekdayMon0 = firstDay === 0 ? 6 : firstDay - 1; // 0=Mon..6=Sun

  return {
    year,
    monthIndex0,
    startKey: keys[0],
    endKey: keys[keys.length - 1],
    keys,
    label: `${MONTH_LONG[monthIndex0]} ${year}`,
    firstWeekdayMon0
  };
}

/**
 * Splits an elapsed interval [startMs, endMs) across every local hour and midnight boundary.
 *
 * @param {number} startMs
 * @param {number} endMs
 * @returns {Array<{ dateKey: string, hour: number, durationMs: number }>}
 */
export function splitIntervalByDayAndHour(startMs, endMs) {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return [];
  }

  const slices = [];
  let cursor = startMs;

  while (cursor < endMs) {
    const d = new Date(cursor);
    const dateKey = toDateKey(d);
    const hour = d.getHours();
    const nextHourBoundary = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour + 1, 0, 0, 0).getTime();
    const segmentEnd = Math.min(endMs, nextHourBoundary);
    const durationMs = segmentEnd - cursor;

    if (durationMs > 0) {
      slices.push({ dateKey, hour, durationMs });
    }
    cursor = segmentEnd;
  }

  return slices;
}

/**
 * Formats a millisecond duration in several display styles.
 * - 'short': "2h 14m", "42m", "< 1m", "0m"
 * - 'detailed': "2h 14m 08s", "18m 42s", "45s", "0s"
 * - 'clock': "04:12" or "1:04:12"
 * - 'axis': "2.5h", "45m", "0m"
 *
 * @param {number} ms
 * @param {'short' | 'detailed' | 'clock' | 'axis'} [style]
 * @returns {string}
 */
export function formatDuration(ms, style = 'short') {
  const safeMs = Math.max(0, Number(ms) || 0);
  const totalSec = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (style === 'clock') {
    if (hours > 0) {
      return `${hours}:${pad2(mins)}:${pad2(secs)}`;
    }
    return `${pad2(mins)}:${pad2(secs)}`;
  }

  if (style === 'axis') {
    if (safeMs === 0) return '0m';
    if (totalSec < 3600) {
      return `${Math.max(1, Math.round(totalSec / 60))}m`;
    }
    const hrsFloat = safeMs / 3600000;
    return `${hrsFloat >= 10 ? Math.round(hrsFloat) : hrsFloat.toFixed(1).replace(/\.0$/, '')}h`;
  }

  if (style === 'detailed') {
    if (totalSec === 0) return '0s';
    if (hours > 0) return `${hours}h ${pad2(mins)}m ${pad2(secs)}s`;
    if (mins > 0) return `${mins}m ${pad2(secs)}s`;
    return `${secs}s`;
  }

  // 'short'
  if (totalSec === 0) return '0m';
  if (totalSec < 60) return '< 1m';
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return `${mins}m`;
}

/**
 * Formats a human-readable date label ("Today", "Yesterday", or "Thu, Dec 17, 2026").
 *
 * @param {string} dateKey
 * @param {string} [todayKey]
 * @returns {string}
 */
export function formatDateLabel(dateKey, todayKey = toDateKey()) {
  if (dateKey === todayKey) {
    const d = parseDateKey(dateKey);
    return `Today · ${WEEKDAY_SHORT[d.getDay()]}, ${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`;
  }
  if (dateKey === addDays(todayKey, -1)) {
    const d = parseDateKey(dateKey);
    return `Yesterday · ${WEEKDAY_SHORT[d.getDay()]}, ${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`;
  }
  const d = parseDateKey(dateKey);
  return `${WEEKDAY_SHORT[d.getDay()]}, ${MONTH_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function formatShortDay(dateKey) {
  const d = parseDateKey(dateKey);
  return `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`;
}

export function formatWeekdayShort(dateKey) {
  const d = parseDateKey(dateKey);
  return WEEKDAY_SHORT[d.getDay()];
}

export function formatWeekdayLong(dayIndexSun0) {
  return WEEKDAY_LONG[dayIndexSun0] || '';
}

export function formatHourLabel(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return '12a';
  if (h === 12) return '12p';
  return h < 12 ? `${h}a` : `${h - 12}p`;
}

export function formatHourRange(hour) {
  const start = formatHourLabel(hour).replace('a', ':00 AM').replace('p', ':00 PM');
  const next = formatHourLabel((hour + 1) % 24).replace('a', ':00 AM').replace('p', ':00 PM');
  return `${start} – ${next}`;
}

/**
 * Formats relative time from epoch ms (e.g. "Just now", "5m ago", "2h ago", "Dec 14").
 *
 * @param {number} timestampMs
 * @param {number} [nowMs]
 * @returns {string}
 */
export function formatRelativeTime(timestampMs, nowMs = Date.now()) {
  if (!timestampMs || !Number.isFinite(timestampMs)) return '—';
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;

  const tsKey = toDateKey(timestampMs);
  const todayKey = toDateKey(nowMs);
  if (tsKey === addDays(todayKey, -1)) return 'Yesterday';

  const d = new Date(timestampMs);
  return `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`;
}
