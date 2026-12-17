/**
 * Tempo MV3 Service Worker
 * Automatically tracks active Chrome tab browsing time and visits with zero external calls.
 * Survives MV3 worker restarts by persisting activeSession in chrome.storage.session
 * and serializing all state transitions through a promise mutex queue.
 */

import { categorizeDomain } from '../shared/categorizer.js';
import { ALARM_NAMES, POLARITY, RUNTIME_MESSAGES, STORAGE_KEYS } from '../shared/constants.js';
import { extractDomain, isDomainExcluded } from '../shared/domain.js';
import { storage } from '../shared/storage.js';
import { toDateKey } from '../shared/time.js';
import { applySlicesToDays, computeFlushSlices, incrementVisit, shouldCountVisit } from './trackerCore.js';

const SESSION_KEYS = {
  ACTIVE_SESSION: 'tempo_active_session',
  LAST_LEAVE: 'tempo_last_leave'
};

let mutexQueue = Promise.resolve();

function withLock(task) {
  const run = mutexQueue.then(() => task());
  mutexQueue = run.catch((err) => {
    console.error('[Tempo SW] Task error:', err);
  });
  return run;
}

function getSessionArea() {
  return chrome.storage.session || chrome.storage.local;
}

async function loadSessionState() {
  const area = getSessionArea();
  const data = await area.get([SESSION_KEYS.ACTIVE_SESSION, SESSION_KEYS.LAST_LEAVE]);
  return {
    activeSession: data[SESSION_KEYS.ACTIVE_SESSION] || null,
    lastLeave: data[SESSION_KEYS.LAST_LEAVE] || null
  };
}

async function saveSessionState(activeSession, lastLeave) {
  const area = getSessionArea();
  await area.set({
    [SESSION_KEYS.ACTIVE_SESSION]: activeSession || null,
    [SESSION_KEYS.LAST_LEAVE]: lastLeave || null
  });
}

async function ensurePulseAlarm() {
  try {
    const existing = await chrome.alarms.get(ALARM_NAMES.PULSE_FLUSH);
    if (!existing) {
      await chrome.alarms.create(ALARM_NAMES.PULSE_FLUSH, { periodInMinutes: 1 });
    }
  } catch (err) {
    console.error('[Tempo SW] Alarm error:', err);
  }
}

function queryIdleState(timeoutSec) {
  const clamped = Math.max(15, Math.min(3600, Number(timeoutSec) || 60));
  return new Promise((resolve) => {
    try {
      chrome.idle.queryState(clamped, (state) => {
        if (chrome.runtime.lastError) {
          resolve('active');
          return;
        }
        resolve(state || 'active');
      });
    } catch {
      resolve('active');
    }
  });
}

function syncIdleDetectionInterval(timeoutSec) {
  const clamped = Math.max(15, Math.min(3600, Number(timeoutSec) || 60));
  try {
    chrome.idle.setDetectionInterval(clamped);
  } catch {
    // ignore
  }
}

async function updateActionBadge(activeSession, settings) {
  try {
    if (settings.paused) {
      await chrome.action.setBadgeText({ text: 'OFF' });
      await chrome.action.setBadgeBackgroundColor({ color: '#F59E0B' });
      return;
    }

    if (!settings.showBadge || !activeSession?.domain) {
      await chrome.action.setBadgeText({ text: '' });
      return;
    }

    const [customRules, customCategories] = await Promise.all([
      storage.getCustomRules(),
      storage.getCustomCategories()
    ]);
    const cat = categorizeDomain(activeSession.domain, customRules, customCategories);

    if (cat.polarity === POLARITY.PRODUCTIVE) {
      await chrome.action.setBadgeText({ text: 'P' });
      await chrome.action.setBadgeBackgroundColor({ color: '#22C55E' });
    } else if (cat.polarity === POLARITY.UNPRODUCTIVE) {
      await chrome.action.setBadgeText({ text: 'U' });
      await chrome.action.setBadgeBackgroundColor({ color: '#F43F5E' });
    } else {
      await chrome.action.setBadgeText({ text: '•' });
      await chrome.action.setBadgeBackgroundColor({ color: '#64748B' });
    }
  } catch {
    // ignore badge errors if browser UI isn't ready
  }
}

/**
 * Flushes any pending elapsed time on activeSession into local daily storage.
 */
async function flushSession(activeSession, nowMs, settings, { deductIdle = false } = {}) {
  if (!activeSession || !activeSession.domain) {
    return { updatedSession: null, touchedKeys: [] };
  }

  const { slices, effectiveEndMs } = computeFlushSlices(activeSession, nowMs, {
    idleTimeoutSec: settings.idleTimeoutSec,
    deductIdle
  });

  if (slices.length === 0) {
    return {
      updatedSession: { ...activeSession, lastFlushedAt: effectiveEndMs },
      touchedKeys: []
    };
  }

  const uniqueDateKeys = [...new Set(slices.map((s) => s.dateKey))];
  const daysMap = await storage.getDays(uniqueDateKeys);
  const { touchedKeys } = applySlicesToDays(daysMap, activeSession.domain, slices, {
    lastVisited: effectiveEndMs,
    lastTitle: activeSession.title || ''
  });

  if (touchedKeys.length > 0) {
    const batch = {};
    for (const dk of touchedKeys) {
      batch[dk] = daysMap[dk];
    }
    await storage.saveDaysBatch(batch);
  }

  return {
    updatedSession: {
      ...activeSession,
      lastFlushedAt: nowMs
    },
    touchedKeys
  };
}

/**
 * Inspects current Chrome window focus, idle state, and active tab,
 * flushes previous time cleanly, and starts/updates the active session.
 */
async function reconcileTrackingState({ deductIdleOnStop = false } = {}) {
  await storage.init();
  const nowMs = Date.now();
  const [settings, sessionState] = await Promise.all([
    storage.getSettings(),
    loadSessionState()
  ]);

  let { activeSession, lastLeave } = sessionState;

  const stopActiveSession = async (deductIdle) => {
    if (activeSession) {
      await flushSession(activeSession, nowMs, settings, { deductIdle });
      lastLeave = {
        domain: activeSession.domain,
        url: activeSession.url,
        leftAt: nowMs
      };
      activeSession = null;
    }
    await saveSessionState(null, lastLeave);
    await updateActionBadge(null, settings);
    return null;
  };

  if (settings.paused) {
    return stopActiveSession(false);
  }

  const idleState = await queryIdleState(settings.idleTimeoutSec);
  if (idleState !== 'active') {
    return stopActiveSession(deductIdleOnStop);
  }

  let focusedWindow = null;
  try {
    focusedWindow = await chrome.windows.getLastFocused({ populate: false });
  } catch {
    focusedWindow = null;
  }

  if (!focusedWindow || !focusedWindow.focused || focusedWindow.id === chrome.windows.WINDOW_ID_NONE) {
    return stopActiveSession(false);
  }

  let activeTab = null;
  try {
    const tabs = await chrome.tabs.query({ active: true, windowId: focusedWindow.id });
    activeTab = tabs && tabs[0] ? tabs[0] : null;
  } catch {
    activeTab = null;
  }

  const nextUrl = activeTab?.url || '';
  const nextDomain = extractDomain(nextUrl);
  const nextTitle = activeTab?.title || '';

  if (!nextDomain || isDomainExcluded(nextDomain, settings.excludedDomains)) {
    return stopActiveSession(false);
  }

  // Same domain continues active session (flush accrued time so far and update metadata)
  if (activeSession && activeSession.domain === nextDomain) {
    const { updatedSession } = await flushSession(activeSession, nowMs, settings);
    activeSession = {
      ...updatedSession,
      tabId: activeTab.id,
      windowId: focusedWindow.id,
      url: nextUrl,
      title: nextTitle || updatedSession.title || '',
      lastFlushedAt: nowMs
    };
    await saveSessionState(activeSession, lastLeave);
    await updateActionBadge(activeSession, settings);
    return activeSession;
  }

  // Switching from a different domain -> flush previous session first
  if (activeSession && activeSession.domain !== nextDomain) {
    await flushSession(activeSession, nowMs, settings);
    lastLeave = {
      domain: activeSession.domain,
      url: activeSession.url,
      leftAt: nowMs
    };
  }

  // Count visit if transitioning to a new domain (respecting quick-bounce filter)
  const countVisit = shouldCountVisit({
    prevSession: activeSession,
    lastLeave,
    nextDomain,
    nextUrl,
    nowMs
  });

  if (countVisit) {
    const todayKey = toDateKey(nowMs);
    const daysMap = await storage.getDays([todayKey]);
    incrementVisit(daysMap, nextDomain, { nowMs, title: nextTitle });
    await storage.saveDaysBatch({ [todayKey]: daysMap[todayKey] });
  }

  activeSession = {
    tabId: activeTab.id,
    windowId: focusedWindow.id,
    domain: nextDomain,
    url: nextUrl,
    title: nextTitle,
    startedAt: nowMs,
    lastFlushedAt: nowMs
  };

  await saveSessionState(activeSession, lastLeave);
  await updateActionBadge(activeSession, settings);
  return activeSession;
}

// ============================================================================
// Synchronous top-level MV3 event listener registration
// ============================================================================

chrome.runtime.onInstalled.addListener(() => {
  withLock(async () => {
    await storage.init();
    const settings = await storage.getSettings();
    syncIdleDetectionInterval(settings.idleTimeoutSec);
    await ensurePulseAlarm();
    await reconcileTrackingState();
  });
});

chrome.runtime.onStartup.addListener(() => {
  withLock(async () => {
    await storage.init();
    const settings = await storage.getSettings();
    syncIdleDetectionInterval(settings.idleTimeoutSec);
    await ensurePulseAlarm();
    await reconcileTrackingState();
  });
});

chrome.tabs.onActivated.addListener(() => {
  withLock(() => reconcileTrackingState());
});

chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (!tab?.active) return;
  if (changeInfo.url || changeInfo.status === 'complete' || changeInfo.title) {
    withLock(() => reconcileTrackingState());
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  withLock(async () => {
    const { activeSession } = await loadSessionState();
    if (activeSession && activeSession.tabId === tabId) {
      await reconcileTrackingState();
    }
  });
});

chrome.windows.onFocusChanged.addListener(() => {
  withLock(() => reconcileTrackingState());
});

chrome.idle.onStateChanged.addListener((newState) => {
  withLock(async () => {
    if (newState === 'idle' || newState === 'locked') {
      await reconcileTrackingState({ deductIdleOnStop: true });
    } else if (newState === 'active') {
      await reconcileTrackingState();
    }
  });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm?.name === ALARM_NAMES.PULSE_FLUSH) {
    withLock(() => reconcileTrackingState());
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (changes[STORAGE_KEYS.SETTINGS] || changes[STORAGE_KEYS.CUSTOM_RULES] || changes[STORAGE_KEYS.CUSTOM_CATEGORIES]) {
    withLock(async () => {
      const settings = await storage.getSettings();
      syncIdleDetectionInterval(settings.idleTimeoutSec);
      await reconcileTrackingState();
    });
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const type = message?.type;
  if (!type) return false;

  if (type === RUNTIME_MESSAGES.FLUSH_NOW) {
    withLock(async () => {
      const activeSession = await reconcileTrackingState();
      const settings = await storage.getSettings();
      return { ok: true, activeSession, settings };
    })
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Flush failed' }));
    return true;
  }

  if (type === RUNTIME_MESSAGES.GET_LIVE_SESSION) {
    withLock(async () => {
      const [{ activeSession }, settings] = await Promise.all([
        loadSessionState(),
        storage.getSettings()
      ]);
      return { ok: true, activeSession, settings };
    })
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Failed to read session' }));
    return true;
  }

  if (type === RUNTIME_MESSAGES.SET_PAUSED) {
    withLock(async () => {
      const nextPaused = Boolean(message.paused);
      const settings = await storage.saveSettings({ paused: nextPaused });
      const activeSession = await reconcileTrackingState();
      return { ok: true, activeSession, settings };
    })
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Pause toggle failed' }));
    return true;
  }

  if (type === RUNTIME_MESSAGES.UPDATE_SETTINGS) {
    withLock(async () => {
      const settings = await storage.saveSettings(message.settings || {});
      syncIdleDetectionInterval(settings.idleTimeoutSec);
      const activeSession = await reconcileTrackingState();
      return { ok: true, activeSession, settings };
    })
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Settings update failed' }));
    return true;
  }

  return false;
});
