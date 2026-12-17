/**
 * Unified local-only StorageAdapter.
 * - Inside Chrome Extension: uses chrome.storage.local (100% local device storage).
 * - Outside Extension (Preview / Static Browser Test): uses window.localStorage with automatic
 *   30-day sample data seeding on first load.
 * Never makes any network requests.
 */

import {
  DEFAULT_CUSTOM_RULES,
  DEFAULT_SETTINGS,
  SCHEMA_VERSION,
  STORAGE_KEYS
} from './constants.js';
import { normalizeDomainInput } from './domain.js';
import { generateSampleDataset } from './sampleData.js';
import { addDays, toDateKey } from './time.js';

const LOCAL_PREFIX = 'tempo_local_v1_';
const PREVIEW_CHANGE_EVENT = 'tempo:storage-changed';

export function isExtensionContext() {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage && chrome.storage.local && chrome.runtime && chrome.runtime.id);
}

async function rawGet(keys) {
  if (isExtensionContext()) {
    return chrome.storage.local.get(keys);
  }
  const result = {};
  const list = Array.isArray(keys) ? keys : keys === null ? getAllLocalKeys() : [keys];
  for (const k of list) {
    try {
      const raw = window.localStorage.getItem(LOCAL_PREFIX + k);
      if (raw !== null) {
        result[k] = JSON.parse(raw);
      }
    } catch {
      // ignore corrupted local entry
    }
  }
  return result;
}

function getAllLocalKeys() {
  const keys = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const k = window.localStorage.key(i);
    if (k && k.startsWith(LOCAL_PREFIX)) {
      keys.push(k.slice(LOCAL_PREFIX.length));
    }
  }
  return keys;
}

async function rawSet(obj) {
  if (isExtensionContext()) {
    await chrome.storage.local.set(obj);
    return;
  }
  const changedKeys = Object.keys(obj);
  for (const [k, v] of Object.entries(obj)) {
    window.localStorage.setItem(LOCAL_PREFIX + k, JSON.stringify(v));
  }
  if (typeof window !== 'undefined' && changedKeys.length > 0) {
    window.dispatchEvent(new CustomEvent(PREVIEW_CHANGE_EVENT, { detail: { keys: changedKeys } }));
  }
}

async function rawRemove(keys) {
  const list = Array.isArray(keys) ? keys : [keys];
  if (list.length === 0) return;
  if (isExtensionContext()) {
    await chrome.storage.local.remove(list);
    return;
  }
  for (const k of list) {
    window.localStorage.removeItem(LOCAL_PREFIX + k);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PREVIEW_CHANGE_EVENT, { detail: { keys: list } }));
  }
}

async function rawGetBytesInUse() {
  if (isExtensionContext() && typeof chrome.storage.local.getBytesInUse === 'function') {
    try {
      return await chrome.storage.local.getBytesInUse(null);
    } catch {
      return 0;
    }
  }
  let total = 0;
  for (const k of getAllLocalKeys()) {
    const raw = window.localStorage.getItem(LOCAL_PREFIX + k) || '';
    total += (k.length + raw.length) * 2;
  }
  return total;
}

function mergeSettings(raw) {
  return {
    ...DEFAULT_SETTINGS,
    ...(raw && typeof raw === 'object' ? raw : {}),
    excludedDomains: Array.isArray(raw?.excludedDomains) ? raw.excludedDomains : []
  };
}

function mergeRules(raw) {
  return {
    domains: raw && typeof raw.domains === 'object' && raw.domains !== null ? { ...raw.domains } : {},
    patterns: Array.isArray(raw?.patterns) ? [...raw.patterns] : []
  };
}

export const storage = {
  isExtensionContext,

  /**
   * Initializes storage defaults. In non-extension preview mode, seeds 30-day sample data once.
   */
  async init() {
    const existing = await rawGet([
      STORAGE_KEYS.SETTINGS,
      STORAGE_KEYS.CUSTOM_RULES,
      STORAGE_KEYS.CUSTOM_CATEGORIES,
      STORAGE_KEYS.DAY_INDEX,
      STORAGE_KEYS.PREVIEW_SEEDED
    ]);

    const updates = {};
    if (!existing[STORAGE_KEYS.SETTINGS]) {
      updates[STORAGE_KEYS.SETTINGS] = { ...DEFAULT_SETTINGS };
    }
    if (!existing[STORAGE_KEYS.CUSTOM_RULES]) {
      updates[STORAGE_KEYS.CUSTOM_RULES] = {
        domains: { ...DEFAULT_CUSTOM_RULES.domains },
        patterns: [...DEFAULT_CUSTOM_RULES.patterns]
      };
    }
    if (!Array.isArray(existing[STORAGE_KEYS.CUSTOM_CATEGORIES])) {
      updates[STORAGE_KEYS.CUSTOM_CATEGORIES] = [];
    }
    if (!Array.isArray(existing[STORAGE_KEYS.DAY_INDEX])) {
      updates[STORAGE_KEYS.DAY_INDEX] = [];
    }

    if (Object.keys(updates).length > 0) {
      await rawSet(updates);
    }

    // Seed sample browsing dataset automatically in preview mode (outside Chrome extension)
    if (!isExtensionContext() && !existing[STORAGE_KEYS.PREVIEW_SEEDED]) {
      await this.loadDemoData();
      await rawSet({ [STORAGE_KEYS.PREVIEW_SEEDED]: true });
    }
  },

  async getSettings() {
    const res = await rawGet([STORAGE_KEYS.SETTINGS]);
    return mergeSettings(res[STORAGE_KEYS.SETTINGS]);
  },

  async saveSettings(partial) {
    const current = await this.getSettings();
    const next = mergeSettings({ ...current, ...partial });
    await rawSet({ [STORAGE_KEYS.SETTINGS]: next });
    return next;
  },

  async getCustomRules() {
    const res = await rawGet([STORAGE_KEYS.CUSTOM_RULES]);
    return mergeRules(res[STORAGE_KEYS.CUSTOM_RULES]);
  },

  async saveCustomRules(rules) {
    const clean = mergeRules(rules);
    await rawSet({ [STORAGE_KEYS.CUSTOM_RULES]: clean });
    return clean;
  },

  async setDomainOverride(domain, polarity, categoryId) {
    const cleanDomain = normalizeDomainInput(domain);
    if (!cleanDomain) return this.getCustomRules();
    const rules = await this.getCustomRules();
    rules.domains[cleanDomain] = { polarity, categoryId };
    return this.saveCustomRules(rules);
  },

  async removeDomainOverride(domain) {
    const cleanDomain = normalizeDomainInput(domain);
    const rules = await this.getCustomRules();
    delete rules.domains[cleanDomain];
    return this.saveCustomRules(rules);
  },

  async addPatternRule(pattern, polarity, categoryId) {
    const cleanPattern = normalizeDomainInput(pattern);
    if (!cleanPattern) return this.getCustomRules();
    const rules = await this.getCustomRules();
    const id = `rule_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    // Replace existing identical pattern if present
    const filtered = rules.patterns.filter((r) => r.pattern !== cleanPattern);
    filtered.unshift({ id, pattern: cleanPattern, polarity, categoryId });
    rules.patterns = filtered;
    return this.saveCustomRules(rules);
  },

  async removePatternRule(ruleId) {
    const rules = await this.getCustomRules();
    rules.patterns = rules.patterns.filter((r) => r.id !== ruleId);
    return this.saveCustomRules(rules);
  },

  async getCustomCategories() {
    const res = await rawGet([STORAGE_KEYS.CUSTOM_CATEGORIES]);
    return Array.isArray(res[STORAGE_KEYS.CUSTOM_CATEGORIES]) ? res[STORAGE_KEYS.CUSTOM_CATEGORIES] : [];
  },

  async addCustomCategory({ name, polarity, color }) {
    const cleanName = String(name || '').trim().slice(0, 32);
    if (!cleanName) throw new Error('Category name is required.');
    const list = await this.getCustomCategories();
    const id = `custom_${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'cat'}_${Date.now().toString(36).slice(-4)}`;
    const next = [...list, { id, name: cleanName, polarity, color, builtIn: false }];
    await rawSet({ [STORAGE_KEYS.CUSTOM_CATEGORIES]: next });
    return { category: next[next.length - 1], categories: next };
  },

  async removeCustomCategory(categoryId) {
    const list = await this.getCustomCategories();
    const next = list.filter((c) => c.id !== categoryId);
    await rawSet({ [STORAGE_KEYS.CUSTOM_CATEGORIES]: next });

    // Clean up any custom rules referencing the removed category
    const rules = await this.getCustomRules();
    let changed = false;
    for (const [dom, rule] of Object.entries(rules.domains)) {
      if (rule.categoryId === categoryId) {
        rules.domains[dom] = {
          ...rule,
          categoryId: rule.polarity === 'productive' ? 'work' : rule.polarity === 'unproductive' ? 'distraction' : 'uncategorized'
        };
        changed = true;
      }
    }
    for (let i = 0; i < rules.patterns.length; i += 1) {
      if (rules.patterns[i].categoryId === categoryId) {
        const p = rules.patterns[i];
        rules.patterns[i] = {
          ...p,
          categoryId: p.polarity === 'productive' ? 'work' : p.polarity === 'unproductive' ? 'distraction' : 'uncategorized'
        };
        changed = true;
      }
    }
    if (changed) {
      await this.saveCustomRules(rules);
    }
    return next;
  },

  async getAllDayKeys() {
    const res = await rawGet([STORAGE_KEYS.DAY_INDEX]);
    const list = Array.isArray(res[STORAGE_KEYS.DAY_INDEX]) ? res[STORAGE_KEYS.DAY_INDEX] : [];
    return [...new Set(list)].sort();
  },

  async getDay(dateKey) {
    const key = `${STORAGE_KEYS.DAY_PREFIX}${dateKey}`;
    const res = await rawGet([key]);
    return res[key] || { date: dateKey, domains: {} };
  },

  async getDays(dateKeys) {
    if (!Array.isArray(dateKeys) || dateKeys.length === 0) return {};
    const storageKeys = dateKeys.map((dk) => `${STORAGE_KEYS.DAY_PREFIX}${dk}`);
    const raw = await rawGet(storageKeys);
    const daysMap = {};
    for (const dk of dateKeys) {
      const item = raw[`${STORAGE_KEYS.DAY_PREFIX}${dk}`];
      if (item && item.domains) {
        daysMap[dk] = item;
      }
    }
    return daysMap;
  },

  async getAllDays() {
    const keys = await this.getAllDayKeys();
    return this.getDays(keys);
  },

  async saveDaysBatch(daysByDateKey) {
    const entries = Object.entries(daysByDateKey || {});
    if (entries.length === 0) return;

    const currentIndex = await this.getAllDayKeys();
    const indexSet = new Set(currentIndex);
    const payload = {};

    for (const [dk, dayObj] of entries) {
      payload[`${STORAGE_KEYS.DAY_PREFIX}${dk}`] = dayObj;
      indexSet.add(dk);
    }

    payload[STORAGE_KEYS.DAY_INDEX] = [...indexSet].sort();
    await rawSet(payload);
  },

  async addExcludedDomain(domainInput) {
    const clean = normalizeDomainInput(domainInput);
    if (!clean) return this.getSettings();
    const settings = await this.getSettings();
    if (!settings.excludedDomains.includes(clean)) {
      return this.saveSettings({
        excludedDomains: [...settings.excludedDomains, clean]
      });
    }
    return settings;
  },

  async removeExcludedDomain(domainInput) {
    const clean = normalizeDomainInput(domainInput);
    const settings = await this.getSettings();
    return this.saveSettings({
      excludedDomains: settings.excludedDomains.filter((d) => d !== clean)
    });
  },

  async getStorageStats() {
    const [bytesUsed, dayKeys] = await Promise.all([
      rawGetBytesInUse(),
      this.getAllDayKeys()
    ]);
    const daysMap = await this.getDays(dayKeys);
    const uniqueDomains = new Set();
    let totalVisits = 0;

    for (const day of Object.values(daysMap)) {
      for (const [dom, stats] of Object.entries(day.domains || {})) {
        uniqueDomains.add(dom);
        totalVisits += Number(stats.visits) || 0;
      }
    }

    return {
      bytesUsed,
      dayCount: dayKeys.length,
      domainCount: uniqueDomains.size,
      totalVisits
    };
  },

  async exportAllData() {
    const [settings, customRules, customCategories, dayKeys] = await Promise.all([
      this.getSettings(),
      this.getCustomRules(),
      this.getCustomCategories(),
      this.getAllDayKeys()
    ]);
    const days = await this.getDays(dayKeys);
    return {
      app: 'Tempo',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      settings,
      customRules,
      customCategories,
      days
    };
  },

  async importAllData(payload) {
    if (!payload || typeof payload !== 'object') {
      throw new Error('Invalid JSON backup structure.');
    }
    if (!payload.days || typeof payload.days !== 'object') {
      throw new Error('Backup file is missing browsing "days" data.');
    }

    // Validate day records strictly
    const validatedDays = {};
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    for (const [dateKey, dayVal] of Object.entries(payload.days)) {
      if (!dateRegex.test(dateKey) || !dayVal || typeof dayVal !== 'object') {
        continue;
      }
      const cleanDomains = {};
      if (dayVal.domains && typeof dayVal.domains === 'object') {
        for (const [dom, info] of Object.entries(dayVal.domains)) {
          if (!info || typeof info !== 'object') continue;
          const timeMs = Math.max(0, Number(info.timeMs) || 0);
          const visits = Math.max(0, Math.round(Number(info.visits) || 0));
          const hourlyMs = {};
          if (info.hourlyMs && typeof info.hourlyMs === 'object') {
            for (const [h, ms] of Object.entries(info.hourlyMs)) {
              const hrNum = Number(h);
              if (Number.isInteger(hrNum) && hrNum >= 0 && hrNum <= 23) {
                hourlyMs[String(hrNum)] = Math.max(0, Number(ms) || 0);
              }
            }
          }
          cleanDomains[dom.toLowerCase()] = {
            timeMs,
            visits,
            lastVisited: Number(info.lastVisited) || Date.now(),
            lastTitle: typeof info.lastTitle === 'string' ? info.lastTitle.slice(0, 200) : '',
            hourlyMs
          };
        }
      }
      validatedDays[dateKey] = { date: dateKey, domains: cleanDomains };
    }

    // Remove existing day keys first so import is clean
    const existingKeys = await this.getAllDayKeys();
    const removeKeys = existingKeys.map((dk) => `${STORAGE_KEYS.DAY_PREFIX}${dk}`);
    if (removeKeys.length > 0) {
      await rawRemove(removeKeys);
    }

    const toStore = {
      [STORAGE_KEYS.SETTINGS]: mergeSettings(payload.settings),
      [STORAGE_KEYS.CUSTOM_RULES]: mergeRules(payload.customRules),
      [STORAGE_KEYS.CUSTOM_CATEGORIES]: Array.isArray(payload.customCategories) ? payload.customCategories : [],
      [STORAGE_KEYS.DAY_INDEX]: Object.keys(validatedDays).sort()
    };

    for (const [dk, dayObj] of Object.entries(validatedDays)) {
      toStore[`${STORAGE_KEYS.DAY_PREFIX}${dk}`] = dayObj;
    }

    await rawSet(toStore);
    return { importedDays: Object.keys(validatedDays).length };
  },

  async clearDay(dateKey) {
    const keys = await this.getAllDayKeys();
    const nextIndex = keys.filter((k) => k !== dateKey);
    await rawRemove([`${STORAGE_KEYS.DAY_PREFIX}${dateKey}`]);
    await rawSet({ [STORAGE_KEYS.DAY_INDEX]: nextIndex });
  },

  async clearOlderThan(keepDays) {
    const cutoff = addDays(toDateKey(), -(Math.max(1, keepDays) - 1));
    const keys = await this.getAllDayKeys();
    const toDelete = keys.filter((k) => k < cutoff);
    const toKeep = keys.filter((k) => k >= cutoff);
    if (toDelete.length > 0) {
      await rawRemove(toDelete.map((dk) => `${STORAGE_KEYS.DAY_PREFIX}${dk}`));
      await rawSet({ [STORAGE_KEYS.DAY_INDEX]: toKeep });
    }
    return toDelete.length;
  },

  async clearAllActivity() {
    const keys = await this.getAllDayKeys();
    if (keys.length > 0) {
      await rawRemove(keys.map((dk) => `${STORAGE_KEYS.DAY_PREFIX}${dk}`));
    }
    await rawSet({ [STORAGE_KEYS.DAY_INDEX]: [] });
  },

  async loadDemoData() {
    const sample = generateSampleDataset(new Date());
    const existingKeys = await this.getAllDayKeys();
    if (existingKeys.length > 0) {
      await rawRemove(existingKeys.map((dk) => `${STORAGE_KEYS.DAY_PREFIX}${dk}`));
    }
    const payload = {
      [STORAGE_KEYS.DAY_INDEX]: sample.dayIndex,
      [STORAGE_KEYS.CUSTOM_RULES]: sample.customRules,
      [STORAGE_KEYS.CUSTOM_CATEGORIES]: sample.customCategories
    };
    for (const [dk, dayObj] of Object.entries(sample.days)) {
      payload[`${STORAGE_KEYS.DAY_PREFIX}${dk}`] = dayObj;
    }
    await rawSet(payload);
    return sample.dayIndex.length;
  },

  onStorageChanged(callback) {
    if (isExtensionContext()) {
      const listener = (changes, areaName) => {
        if (areaName === 'local') {
          callback(Object.keys(changes));
        }
      };
      chrome.storage.onChanged.addListener(listener);
      return () => chrome.storage.onChanged.removeListener(listener);
    }

    if (typeof window !== 'undefined') {
      const handler = (evt) => {
        callback(evt?.detail?.keys || []);
      };
      window.addEventListener(PREVIEW_CHANGE_EVENT, handler);
      return () => window.removeEventListener(PREVIEW_CHANGE_EVENT, handler);
    }
    return () => {};
  }
};
