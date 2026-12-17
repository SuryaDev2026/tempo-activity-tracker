import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySlicesToDays,
  computeFlushSlices,
  incrementVisit,
  shouldCountVisit
} from '../src/background/trackerCore.js';

test('computeFlushSlices caps huge sleep gaps and deducts idle window when deductIdle is true', () => {
  const start = new Date(2026, 11, 17, 10, 0, 0).getTime();
  const session = {
    domain: 'github.com',
    startedAt: start,
    lastFlushedAt: start,
    title: 'Tempo'
  };

  // Normal 90s flush
  const normal = computeFlushSlices(session, start + 90_000, { idleTimeoutSec: 60 });
  assert.equal(normal.capped, false);
  assert.equal(normal.slices[0].durationMs, 90_000);

  // Idle deduction: 100s elapsed with 60s idle timeout -> 40s active time credited
  const idleRes = computeFlushSlices(session, start + 100_000, { idleTimeoutSec: 60, deductIdle: true });
  assert.equal(idleRes.slices[0].durationMs, 40_000);

  // Laptop lid closed overnight (8 hours elapsed) -> capped at 180s
  const sleepRes = computeFlushSlices(session, start + 8 * 3600_000, { idleTimeoutSec: 60 });
  assert.equal(sleepRes.capped, true);
  assert.equal(sleepRes.slices[0].durationMs, 180_000);
});

test('applySlicesToDays populates timeMs and hourlyMs across midnight', () => {
  const start = new Date(2026, 11, 17, 23, 58, 0).getTime();
  const end = new Date(2026, 11, 18, 0, 1, 0).getTime();
  const session = { domain: 'developer.mozilla.org', startedAt: start, lastFlushedAt: start };

  const { slices } = computeFlushSlices(session, end, { idleTimeoutSec: 120 });
  const daysMap = {};
  const res = applySlicesToDays(daysMap, 'developer.mozilla.org', slices, {
    lastVisited: end,
    lastTitle: 'MDN Web Docs'
  });

  assert.deepEqual(res.touchedKeys.sort(), ['2026-12-17', '2026-12-18']);
  assert.equal(daysMap['2026-12-17'].domains['developer.mozilla.org'].timeMs, 120_000);
  assert.equal(daysMap['2026-12-17'].domains['developer.mozilla.org'].hourlyMs['23'], 120_000);
  assert.equal(daysMap['2026-12-18'].domains['developer.mozilla.org'].timeMs, 60_000);
  assert.equal(daysMap['2026-12-18'].domains['developer.mozilla.org'].hourlyMs['0'], 60_000);
});

test('shouldCountVisit prevents double-counting SPA navigation and <5s bounces', () => {
  const now = 1_765_000_000_000;

  // Same domain active -> false
  assert.equal(shouldCountVisit({
    prevSession: { domain: 'github.com', url: 'https://github.com/a' },
    nextDomain: 'github.com',
    nextUrl: 'https://github.com/b',
    nowMs: now
  }), false);

  // Switching to a new domain -> true
  assert.equal(shouldCountVisit({
    prevSession: { domain: 'github.com' },
    nextDomain: 'stackoverflow.com',
    nextUrl: 'https://stackoverflow.com/q/1',
    nowMs: now
  }), true);

  // Quick bounce back within 5s to exact same URL -> false
  assert.equal(shouldCountVisit({
    prevSession: { domain: 'stackoverflow.com' },
    lastLeave: { domain: 'github.com', url: 'https://github.com/a', leftAt: now - 2500 },
    nextDomain: 'github.com',
    nextUrl: 'https://github.com/a',
    nowMs: now
  }), false);

  // Returning after >5s -> true
  assert.equal(shouldCountVisit({
    prevSession: { domain: 'stackoverflow.com' },
    lastLeave: { domain: 'github.com', url: 'https://github.com/a', leftAt: now - 8000 },
    nextDomain: 'github.com',
    nextUrl: 'https://github.com/a',
    nowMs: now
  }), true);
});

test('incrementVisit creates and increments daily domain records', () => {
  const daysMap = {};
  const ts = new Date(2026, 11, 17, 14, 15, 0).getTime();
  const dk = incrementVisit(daysMap, 'react.dev', { nowMs: ts, title: 'React' });
  assert.equal(dk, '2026-12-17');
  assert.equal(daysMap['2026-12-17'].domains['react.dev'].visits, 1);
  incrementVisit(daysMap, 'react.dev', { nowMs: ts + 10_000, title: 'Hooks' });
  assert.equal(daysMap['2026-12-17'].domains['react.dev'].visits, 2);
  assert.equal(daysMap['2026-12-17'].domains['react.dev'].lastTitle, 'Hooks');
});
