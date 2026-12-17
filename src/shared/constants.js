/**
 * Core constants, storage keys, polarities, built-in categories, and default settings.
 * Zero external dependencies — safe for both MV3 service worker and UI pages.
 */

export const APP_NAME = 'Tempo';
export const SCHEMA_VERSION = 1;

export const STORAGE_KEYS = {
  DAY_PREFIX: 'day_',
  DAY_INDEX: 'dayIndex',
  SETTINGS: 'settings',
  CUSTOM_RULES: 'customRules',
  CUSTOM_CATEGORIES: 'customCategories',
  ACTIVE_SESSION_FALLBACK: '_activeSession',
  LAST_LEAVE_FALLBACK: '_lastLeave',
  PREVIEW_SEEDED: '_previewSeeded'
};

export const POLARITY = {
  PRODUCTIVE: 'productive',
  UNPRODUCTIVE: 'unproductive',
  NEUTRAL: 'neutral'
};

export const POLARITY_META = {
  [POLARITY.PRODUCTIVE]: {
    id: POLARITY.PRODUCTIVE,
    label: 'Productive',
    shortLabel: 'Prod',
    color: '#22C55E',
    chartColor: '#34D399'
  },
  [POLARITY.UNPRODUCTIVE]: {
    id: POLARITY.UNPRODUCTIVE,
    label: 'Unproductive',
    shortLabel: 'Distract',
    color: '#F43F5E',
    chartColor: '#FB7185'
  },
  [POLARITY.NEUTRAL]: {
    id: POLARITY.NEUTRAL,
    label: 'Neutral',
    shortLabel: 'Neutral',
    color: '#64748B',
    chartColor: '#94A3B8'
  }
};

export const BUILT_IN_CATEGORIES = {
  coding: {
    id: 'coding',
    name: 'Coding & Dev',
    polarity: POLARITY.PRODUCTIVE,
    color: '#34D399',
    builtIn: true
  },
  docs: {
    id: 'docs',
    name: 'Documentation',
    polarity: POLARITY.PRODUCTIVE,
    color: '#10B981',
    builtIn: true
  },
  learning: {
    id: 'learning',
    name: 'Learning & Education',
    polarity: POLARITY.PRODUCTIVE,
    color: '#2DD4BF',
    builtIn: true
  },
  work: {
    id: 'work',
    name: 'Work & Productivity',
    polarity: POLARITY.PRODUCTIVE,
    color: '#38BDF8',
    builtIn: true
  },
  design: {
    id: 'design',
    name: 'Design & Writing',
    polarity: POLARITY.PRODUCTIVE,
    color: '#60A5FA',
    builtIn: true
  },
  social: {
    id: 'social',
    name: 'Social Media',
    polarity: POLARITY.UNPRODUCTIVE,
    color: '#FB7185',
    builtIn: true
  },
  entertainment: {
    id: 'entertainment',
    name: 'Entertainment & Video',
    polarity: POLARITY.UNPRODUCTIVE,
    color: '#F43F5E',
    builtIn: true
  },
  gaming: {
    id: 'gaming',
    name: 'Gaming',
    polarity: POLARITY.UNPRODUCTIVE,
    color: '#FB923C',
    builtIn: true
  },
  shopping: {
    id: 'shopping',
    name: 'Shopping',
    polarity: POLARITY.UNPRODUCTIVE,
    color: '#F59E0B',
    builtIn: true
  },
  distraction: {
    id: 'distraction',
    name: 'Time-Wasting & Memes',
    polarity: POLARITY.UNPRODUCTIVE,
    color: '#EF4444',
    builtIn: true
  },
  search: {
    id: 'search',
    name: 'Search & Reference',
    polarity: POLARITY.NEUTRAL,
    color: '#94A3B8',
    builtIn: true
  },
  communication: {
    id: 'communication',
    name: 'Email & Messaging',
    polarity: POLARITY.NEUTRAL,
    color: '#64748B',
    builtIn: true
  },
  news: {
    id: 'news',
    name: 'News & Reading',
    polarity: POLARITY.NEUTRAL,
    color: '#78909C',
    builtIn: true
  },
  uncategorized: {
    id: 'uncategorized',
    name: 'Uncategorized',
    polarity: POLARITY.NEUTRAL,
    color: '#475569',
    builtIn: true
  }
};

/**
 * Curated dark-friendly swatch palette for custom categories (deliberately avoids purple/violet).
 */
export const CUSTOM_CATEGORY_COLORS = [
  '#34D399', // Emerald
  '#2DD4BF', // Teal
  '#38BDF8', // Sky
  '#60A5FA', // Blue
  '#F59E0B', // Amber
  '#FB923C', // Orange
  '#FB7185', // Coral
  '#F43F5E', // Rose
  '#94A3B8'  // Slate
];

export const DEFAULT_SETTINGS = {
  paused: false,
  idleTimeoutSec: 60,
  showBadge: true,
  dailyProductiveGoalMin: 240,
  dailyUnproductiveLimitMin: 90,
  excludedDomains: []
};

export const DEFAULT_CUSTOM_RULES = {
  domains: {},
  patterns: []
};

export const ALARM_NAMES = {
  PULSE_FLUSH: 'pulse-flush'
};

export const RUNTIME_MESSAGES = {
  FLUSH_NOW: 'FLUSH_NOW',
  GET_LIVE_SESSION: 'GET_LIVE_SESSION',
  SET_PAUSED: 'SET_PAUSED',
  UPDATE_SETTINGS: 'UPDATE_SETTINGS'
};
