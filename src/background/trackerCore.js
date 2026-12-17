/**
 * Pure deterministic state-transition helpers for the background activity tracker.
 * Kept isolated from chrome.* globals so all core timing, sleep-gap protection,
 * midnight splitting, and visit counting logic is 100% unit-testable in Node.js.
 */

import { splitIntervalByDayAndHour, toDateKey } from '../shared/time.js';

/**
 * Computes time slices to persist from an active session up to nowMs.
 * Enforces:
 * - Idle time deduction when chrome.idle triggers 'idle' / 'locked'
 * - Sleep/hibernate gap capping (max single flush = max(2 * idleTimeout, 180s))
 * - Midnight and hourly boundary splitting
 *
 * @param {{ domain: string, startedAt: number, lastFlushedAt?: number, title?: string } | null} activeSession
 * @param {number} nowMs
 * @param {{ idleTimeoutSec?: number, deductIdle?: boolean }} [options]
 * @returns {{ slices: Array<{ dateKey: string, hour: number, durationMs: number }>, effectiveEndMs: number, capped: boolean }}
 */
export function computeFlushSlices(activeSession, nowMs, options = {}) {
  if (!activeSession || !activeSession.domain) {
    return { slices: [], effectiveEndMs: nowMs, capped: false };
  }

  const idleTimeoutSec = Math.max(15, Number(options.idleTimeoutSec) || 60);
  const deductIdle = Boolean(options.deductIdle);
  const startMs = Number(activeSession.lastFlushedAt || activeSession.startedAt);

  if (!Number.isFinite(startMs) || !Number.isFinite(nowMs) || nowMs <= startMs) {
    return { slices: [], effectiveEndMs: startMs || nowMs, capped: false };
  }

  let endMs = nowMs;
  if (deductIdle) {
    endMs = Math.max(startMs, nowMs - idleTimeoutSec * 1000);
  }

  const maxTickMs = Math.max(idleTimeoutSec * 1000 * 2, 180_000);
  let capped = false;
  if (endMs - startMs > maxTickMs) {
    endMs = startMs + maxTickMs;
    capped = true;
  }

  if (endMs <= startMs) {
    return { slices: [], effectiveEndMs: startMs, capped };
  }

  const slices = splitIntervalByDayAndHour(startMs, endMs);
  return { slices, effectiveEndMs: endMs, capped };
}

/**
 * Applies computed time slices into a map of daily storage records.
 *
 * @param {Record<string, { date: string, domains: Record<string, any> }>} daysMap
 * @param {string} domain
 * @param {Array<{ dateKey: string, hour: number, durationMs: number }>} slices
 * @param {{ lastVisited?: number, lastTitle?: string }} [meta]
 * @returns {{ touchedKeys: string[], totalAddedMs: number }}
 */
export function applySlicesToDays(daysMap, domain, slices, meta = {}) {
  const touched = new Set();
  let totalAddedMs = 0;
  if (!domain || !Array.isArray(slices) || slices.length === 0) {
    return { touchedKeys: [], totalAddedMs: 0 };
  }

  for (const slice of slices) {
    if (!slice || slice.durationMs <= 0) continue;
    const { dateKey, hour, durationMs } = slice;

    if (!daysMap[dateKey]) {
      daysMap[dateKey] = { date: dateKey, domains: {} };
    }
    if (!daysMap[dateKey].domains) {
      daysMap[dateKey].domains = {};
    }
    if (!daysMap[dateKey].domains[domain]) {
      daysMap[dateKey].domains[domain] = {
        timeMs: 0,
        visits: 0,
        lastVisited: 0,
        lastTitle: '',
        hourlyMs: {}
      };
    }

    const entry = daysMap[dateKey].domains[domain];
    entry.timeMs = (Number(entry.timeMs) || 0) + durationMs;
    if (!entry.hourlyMs || typeof entry.hourlyMs !== 'object') {
      entry.hourlyMs = {};
    }
    const hrKey = String(hour);
    entry.hourlyMs[hrKey] = (Number(entry.hourlyMs[hrKey]) || 0) + durationMs;

    if (meta.lastVisited && meta.lastVisited > (entry.lastVisited || 0)) {
      entry.lastVisited = meta.lastVisited;
    }
    if (meta.lastTitle && typeof meta.lastTitle === 'string') {
      entry.lastTitle = meta.lastTitle.slice(0, 200);
    }

    touched.add(dateKey);
    totalAddedMs += durationMs;
  }

  return { touchedKeys: [...touched], totalAddedMs };
}

/**
 * Determines whether transitioning to nextDomain/nextUrl should increment a website visit.
 * - Switching to a new domain counts as +1 visit.
 * - Navigating within the exact same active domain does NOT double-count a visit.
 * - Quickly bouncing back to the exact previous URL within bounceWindowMs (5s) does NOT count.
 *
 * @param {{ prevSession?: { domain?: string, url?: string } | null, lastLeave?: { domain?: string, url?: string, leftAt?: number } | null, nextDomain: string | null, nextUrl?: string, nowMs: number, bounceWindowMs?: number }} params
 * @returns {boolean}
 */
export function shouldCountVisit({
  prevSession = null,
  lastLeave = null,
  nextDomain,
  nextUrl = '',
  nowMs,
  bounceWindowMs = 5000
}) {
  if (!nextDomain) return false;
  if (prevSession && prevSession.domain === nextDomain) {
    return false;
  }
  if (
    lastLeave &&
    lastLeave.domain === nextDomain &&
    typeof lastLeave.leftAt === 'number' &&
    nowMs - lastLeave.leftAt <= bounceWindowMs &&
    (!nextUrl || !lastLeave.url || lastLeave.url === nextUrl)
  ) {
    return false;
  }
  return true;
}

/**
 * Increments a domain's visit count on the given day object (creating entries if needed).
 *
 * @param {Record<string, { date: string, domains: Record<string, any> }>} daysMap
 * @param {string} domain
 * @param {{ nowMs?: number, title?: string }} [meta]
 * @returns {string} dateKey modified
 */
export function incrementVisit(daysMap, domain, meta = {}) {
  const nowMs = meta.nowMs || Date.now();
  const dateKey = toDateKey(nowMs);

  if (!daysMap[dateKey]) {
    daysMap[dateKey] = { date: dateKey, domains: {} };
  }
  if (!daysMap[dateKey].domains) {
    daysMap[dateKey].domains = {};
  }
  if (!daysMap[dateKey].domains[domain]) {
    daysMap[dateKey].domains[domain] = {
      timeMs: 0,
      visits: 0,
      lastVisited: nowMs,
      lastTitle: '',
      hourlyMs: {}
    };
  }

  const entry = daysMap[dateKey].domains[domain];
  entry.visits = (Number(entry.visits) || 0) + 1;
  entry.lastVisited = Math.max(Number(entry.lastVisited) || 0, nowMs);
  if (meta.title && typeof meta.title === 'string') {
    entry.lastTitle = meta.title.slice(0, 200);
  }

  return dateKey;
}
