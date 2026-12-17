import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  formatDuration,
  getLastNDaysKeys,
  getMonthRange,
  getWeekRange,
  splitIntervalByDayAndHour,
  toDateKey
} from '../src/shared/time.js';

test('toDateKey and addDays handle local month/year boundaries cleanly', () => {
  const d = new Date(2026, 11, 31, 23, 50, 0); // Dec 31, 2026
  const key = toDateKey(d);
  assert.equal(key, '2026-12-31');
  assert.equal(addDays(key, 1), '2027-01-01');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
});

test('splitIntervalByDayAndHour splits across hour and midnight boundaries accurately', () => {
  const start = new Date(2026, 11, 17, 23, 55, 0, 0).getTime(); // 23:55:00
  const end = new Date(2026, 11, 18, 1, 10, 0, 0).getTime();   // next day 01:10:00 (75 min total)

  const slices = splitIntervalByDayAndHour(start, end);
  assert.equal(slices.length, 3);

  assert.deepEqual(slices[0], { dateKey: '2026-12-17', hour: 23, durationMs: 5 * 60 * 1000 });
  assert.deepEqual(slices[1], { dateKey: '2026-12-18', hour: 0, durationMs: 60 * 60 * 1000 });
  assert.deepEqual(slices[2], { dateKey: '2026-12-18', hour: 1, durationMs: 10 * 60 * 1000 });

  const sum = slices.reduce((acc, s) => acc + s.durationMs, 0);
  assert.equal(sum, 75 * 60 * 1000);
});

test('getWeekRange returns Monday-Sunday week containing anchor date', () => {
  // Dec 17, 2026 is Thursday -> Monday is Dec 14, Sunday is Dec 20
  const week = getWeekRange('2026-12-17');
  assert.equal(week.startKey, '2026-12-14');
  assert.equal(week.endKey, '2026-12-20');
  assert.equal(week.keys.length, 7);
});

test('getMonthRange and getLastNDaysKeys return exact calendar spans', () => {
  const febLeap = getMonthRange(2024, 1); // Feb 2024 (29 days)
  assert.equal(febLeap.keys.length, 29);
  assert.equal(febLeap.startKey, '2024-02-01');
  assert.equal(febLeap.endKey, '2024-02-29');

  const last7 = getLastNDaysKeys('2026-12-17', 7);
  assert.equal(last7.length, 7);
  assert.equal(last7[0], '2026-12-11');
  assert.equal(last7[6], '2026-12-17');
});

test('formatDuration renders short, detailed, clock, and axis styles cleanly', () => {
  assert.equal(formatDuration(0, 'short'), '0m');
  assert.equal(formatDuration(25_000, 'short'), '< 1m');
  assert.equal(formatDuration(42 * 60_000, 'short'), '42m');
  assert.equal(formatDuration((2 * 3600 + 14 * 60) * 1000, 'short'), '2h 14m');
  assert.equal(formatDuration((1 * 3600 + 4 * 60 + 8) * 1000, 'clock'), '1:04:08');
  assert.equal(formatDuration(90 * 60_000, 'axis'), '1.5h');
});
