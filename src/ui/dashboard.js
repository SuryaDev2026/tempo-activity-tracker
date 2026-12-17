/**
 * Tempo Web App Dashboard Controller
 * Manages routing across 6 views (Dashboard, Website Analytics, Visual Reports,
 * Activity History, Categories & Rules, Settings & Privacy), inline site reclassification,
 * Site Detail Slide-Over Drawer, JSON/CSV import & export, and live Chrome tracking sync.
 */

import {
  aggregatePeriod,
  computeDayComparison,
  computeDayOfWeekStats,
  computeDomainHistory,
  computeInsights,
  serializeSitesToCsv
} from '../shared/analytics.js';
import { categorizeDomain, getAllCategories, getBuiltInRulesList } from '../shared/categorizer.js';
import {
  CUSTOM_CATEGORY_COLORS,
  POLARITY,
  POLARITY_META,
  RUNTIME_MESSAGES
} from '../shared/constants.js';
import { escapeHtml, normalizeDomainInput } from '../shared/domain.js';
import { bindFaviconFallbacks, icon, renderSiteAvatarHtml } from '../shared/icons.js';
import { isExtensionContext, storage } from '../shared/storage.js';
import {
  addDays,
  formatDateLabel,
  formatDuration,
  formatHourRange,
  formatRelativeTime,
  getLastNDaysKeys,
  getMonthRange,
  getWeekRange,
  parseDateKey,
  toDateKey
} from '../shared/time.js';
import {
  renderCategoryBars,
  renderDayOfWeekChart,
  renderDonutChart,
  renderSparkline,
  renderStackedBarChart
} from './charts.js';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'analytics', label: 'Website Analytics', icon: 'analytics' },
  { id: 'reports', label: 'Visual Reports', icon: 'reports' },
  { id: 'history', label: 'Activity History', icon: 'history' },
  { id: 'categories', label: 'Categories & Rules', icon: 'categories' },
  { id: 'settings', label: 'Settings & Privacy', icon: 'settings' }
];

const state = {
  route: 'dashboard',
  daysMap: {},
  dayKeys: [],
  settings: null,
  customRules: { domains: {}, patterns: [] },
  customCategories: [],
  liveSession: null,
  previewBannerDismissed: false,

  // Analytics view state
  analyticsRange: '7d',
  analyticsSearch: '',
  analyticsPolarity: 'all',
  analyticsSort: 'time',

  // Reports view state
  reportsRange: 14,
  reportsShowTrend: false,

  // History view state
  historyGranularity: 'week', // 'day' | 'week' | 'month'
  historyAnchorDate: toDateKey(),
  historyMonthYear: new Date().getFullYear(),
  historyMonthIndex: new Date().getMonth(),

  // Categories view state
  ruleFormPolarity: POLARITY.PRODUCTIVE,
  newCatPolarity: POLARITY.PRODUCTIVE,
  newCatColor: CUSTOM_CATEGORY_COLORS[0],
  builtInSearch: '',
  builtInPolarity: 'all',

  // Drawer state
  drawerDomain: null
};

let liveTimerHandle = null;
let confirmHandler = null;

// ============================================================================
// Messaging & Data Loading
// ============================================================================

function sendExtensionMessage(msg) {
  if (!isExtensionContext()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(msg, (response) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve(response || null);
      });
    } catch {
      resolve(null);
    }
  });
}

async function loadAllState({ flushFirst = false } = {}) {
  if (flushFirst && isExtensionContext()) {
    const res = await sendExtensionMessage({ type: RUNTIME_MESSAGES.FLUSH_NOW });
    if (res && res.ok) {
      state.liveSession = res.activeSession || null;
    }
  } else if (isExtensionContext()) {
    const res = await sendExtensionMessage({ type: RUNTIME_MESSAGES.GET_LIVE_SESSION });
    if (res && res.ok) {
      state.liveSession = res.activeSession || null;
    }
  }

  const [settings, customRules, customCategories, dayKeys] = await Promise.all([
    storage.getSettings(),
    storage.getCustomRules(),
    storage.getCustomCategories(),
    storage.getAllDayKeys()
  ]);

  const daysMap = await storage.getDays(dayKeys);
  state.settings = settings;
  state.customRules = customRules;
  state.customCategories = customCategories;
  state.dayKeys = dayKeys;
  state.daysMap = daysMap;
}

function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3000);
}

function openConfirmModal(title, desc, onConfirm) {
  const modal = document.getElementById('confirm-modal');
  document.getElementById('confirm-modal-title').textContent = title;
  document.getElementById('confirm-modal-desc').textContent = desc;
  confirmHandler = onConfirm;
  modal.classList.remove('is-hidden');
}

function closeConfirmModal() {
  const modal = document.getElementById('confirm-modal');
  modal.classList.add('is-hidden');
  confirmHandler = null;
}

// ============================================================================
// Category Select Builder & Inline Reclassification
// ============================================================================

function buildCategoryOptionsHtml(selectedCategoryId, filterPolarity = null) {
  const all = Object.values(getAllCategories(state.customCategories));
  const groups = [
    { polarity: POLARITY.PRODUCTIVE, label: 'Productive' },
    { polarity: POLARITY.UNPRODUCTIVE, label: 'Unproductive' },
    { polarity: POLARITY.NEUTRAL, label: 'Neutral' }
  ].filter((g) => !filterPolarity || g.polarity === filterPolarity);

  return groups.map((group) => {
    const items = all.filter((c) => c.polarity === group.polarity);
    if (items.length === 0) return '';
    const opts = items.map((c) => {
      const sel = c.id === selectedCategoryId ? 'selected' : '';
      return `<option value="${escapeHtml(c.id)}" data-polarity="${escapeHtml(c.polarity)}" ${sel}>${escapeHtml(c.name)}</option>`;
    }).join('');
    return `<optgroup label="${group.label}">${opts}</optgroup>`;
  }).join('');
}

function renderInlineCategorySelect(domain, category) {
  const pol = category.polarity || POLARITY.NEUTRAL;
  return `
    <span class="cat-select-wrap">
      <select
        class="cat-select cat-select--${escapeHtml(pol)}"
        data-action="reclassify-domain"
        data-domain="${escapeHtml(domain)}"
        aria-label="Category for ${escapeHtml(domain)}"
      >
        ${buildCategoryOptionsHtml(category.categoryId)}
      </select>
    </span>
  `;
}

async function handleDomainReclassify(domain, categoryId) {
  const allCats = getAllCategories(state.customCategories);
  const chosen = allCats[categoryId];
  if (!chosen) return;
  state.customRules = await storage.setDomainOverride(domain, chosen.polarity, chosen.id);
  showToast(`${domain} → ${chosen.name} (${POLARITY_META[chosen.polarity].label})`);
  renderCurrentView();
  if (state.drawerDomain === domain) {
    renderDrawerContent(domain);
  }
}

// ============================================================================
// Sidebar & Status Chrome
// ============================================================================

function renderSidebarChrome() {
  NAV_ITEMS.forEach((item) => {
    const btn = document.getElementById(`nav-${item.id}`);
    if (!btn) return;
    btn.classList.toggle('is-active', state.route === item.id);
    btn.innerHTML = `${icon(item.icon, 16)}<span>${escapeHtml(item.label)}</span>`;
  });

  const shieldEl = document.getElementById('sidebar-shield-icon');
  if (shieldEl) shieldEl.innerHTML = icon('shield', 14);

  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  if (mobileMenuBtn) mobileMenuBtn.innerHTML = icon('menu', 18);

  const drawerCloseBtn = document.getElementById('drawer-close-btn');
  if (drawerCloseBtn) drawerCloseBtn.innerHTML = icon('close', 17);

  // Preview banner
  const previewBanner = document.getElementById('preview-banner');
  if (previewBanner) {
    previewBanner.classList.toggle('is-hidden', isExtensionContext() || state.previewBannerDismissed);
  }

  updateLiveStatusPanel();
}

function updateLiveStatusPanel() {
  const dot = document.getElementById('tracking-status-dot');
  const label = document.getElementById('tracking-status-label');
  const pauseBtn = document.getElementById('sidebar-pause-btn');
  const domainEl = document.getElementById('sidebar-active-domain');
  const metaEl = document.getElementById('sidebar-active-meta');
  if (!dot || !label || !pauseBtn || !domainEl || !metaEl) return;

  const paused = Boolean(state.settings?.paused);
  dot.classList.remove('is-paused', 'is-preview');

  if (paused) {
    dot.classList.add('is-paused');
    label.textContent = 'Paused';
    pauseBtn.textContent = 'Resume';
    domainEl.textContent = 'Tracking paused';
    metaEl.textContent = 'Click Resume to record tabs';
    return;
  }

  pauseBtn.textContent = 'Pause';
  if (!isExtensionContext()) {
    dot.classList.add('is-preview');
    label.textContent = 'Preview';
    domainEl.textContent = 'Sample Dataset (30d)';
    metaEl.textContent = 'Load in Chrome for live tabs';
    return;
  }

  label.textContent = 'Tracking';
  if (state.liveSession && state.liveSession.domain) {
    domainEl.textContent = state.liveSession.domain;
    const elapsed = Math.max(0, Date.now() - (state.liveSession.startedAt || Date.now()));
    metaEl.textContent = `Active · ${formatDuration(elapsed, 'clock')}`;
  } else {
    domainEl.textContent = 'Waiting for web tab';
    metaEl.textContent = 'Tracks http/https tabs';
  }
}

// ============================================================================
// View 1: Daily Dashboard
// ============================================================================

function renderDashboardView(root) {
  const todayKey = toDateKey();
  const yesterdayKey = addDays(todayKey, -1);

  const todayAgg = aggregatePeriod(state.daysMap, [todayKey], state.customRules, state.customCategories);
  const yesterdayAgg = aggregatePeriod(state.daysMap, [yesterdayKey], state.customRules, state.customCategories);
  const cmp = computeDayComparison(todayAgg, yesterdayAgg);

  const goalMs = (state.settings?.dailyProductiveGoalMin || 240) * 60_000;
  const limitMs = (state.settings?.dailyUnproductiveLimitMin || 90) * 60_000;
  const goalPct = Math.min(100, Math.round((todayAgg.productiveMs / Math.max(1, goalMs)) * 100));
  const limitPct = Math.min(100, Math.round((todayAgg.unproductiveMs / Math.max(1, limitMs)) * 100));

  const formatDelta = (pct, goodWhenPositive = true) => {
    if (pct === null) return '<span class="kpi-delta kpi-delta--neutral">No yesterday baseline</span>';
    if (pct === 0) return '<span class="kpi-delta kpi-delta--neutral">Same as yesterday</span>';
    const sign = pct > 0 ? '+' : '';
    const isGood = goodWhenPositive ? pct > 0 : pct < 0;
    const cls = isGood ? 'kpi-delta--good' : 'kpi-delta--warn';
    return `<span class="kpi-delta ${cls}">${sign}${pct}% vs yesterday</span>`;
  };

  const topByTime = todayAgg.sites.slice(0, 6);
  const topByVisits = [...todayAgg.sites]
    .sort((a, b) => b.visits - a.visits || b.timeMs - a.timeMs)
    .slice(0, 6);
  const maxTimeSite = Math.max(1, ...topByTime.map((s) => s.timeMs));
  const maxVisitSite = Math.max(1, ...topByVisits.map((s) => s.visits));

  root.innerHTML = `
    <div class="page-header">
      <div class="page-title-group">
        <h1 class="page-title">Daily Productivity Dashboard</h1>
        <p class="page-subtitle">${escapeHtml(formatDateLabel(todayKey, todayKey))} · ${todayAgg.uniqueDomains} websites visited today</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn" id="dash-refresh-btn">${icon('refresh', 14)}<span>Refresh</span></button>
        <button type="button" class="btn" data-jump-route="analytics">${icon('analytics', 14)}<span>Full Analytics</span></button>
      </div>
    </div>

    <section class="kpi-grid" aria-label="Daily summary metrics">
      <article class="card kpi-card">
        <div class="kpi-label"><span>Total Browsing Time</span><span class="muted mono">${todayAgg.uniqueDomains} sites</span></div>
        <div class="kpi-value">${formatDuration(todayAgg.totalMs)}</div>
        <div class="kpi-meta">
          ${formatDelta(cmp.totalDeltaPct, true)}
          <span class="muted">Avg ${formatDuration(todayAgg.avgSessionMs)}/visit</span>
        </div>
      </article>

      <article class="card kpi-card">
        <div class="kpi-label"><span>Productive Time</span><span class="mono" style="color:#6EE7B7;">${todayAgg.productiveSharePct.toFixed(0)}%</span></div>
        <div class="kpi-value kpi-value--prod">${formatDuration(todayAgg.productiveMs)}</div>
        <div class="kpi-progress"><div class="kpi-progress-fill" style="width:${goalPct}%;background:var(--prod-chart);"></div></div>
        <div class="kpi-meta">
          <span>Goal: ${formatDuration(goalMs)}</span>
          <span class="mono">${goalPct}%</span>
        </div>
      </article>

      <article class="card kpi-card">
        <div class="kpi-label"><span>Unproductive Time</span><span class="mono" style="color:#FDA4AF;">${todayAgg.unproductiveSharePct.toFixed(0)}%</span></div>
        <div class="kpi-value kpi-value--unprod">${formatDuration(todayAgg.unproductiveMs)}</div>
        <div class="kpi-progress"><div class="kpi-progress-fill" style="width:${limitPct}%;background:var(--unprod-chart);"></div></div>
        <div class="kpi-meta">
          <span>Limit: ${formatDuration(limitMs)}</span>
          <span class="mono">${limitPct}%</span>
        </div>
      </article>

      <article class="card kpi-card">
        <div class="kpi-label"><span>Total Website Visits</span><span class="muted">Focus ${todayAgg.focusScore !== null ? `${todayAgg.focusScore}%` : '—'}</span></div>
        <div class="kpi-value">${todayAgg.totalVisits}</div>
        <div class="kpi-meta">
          ${formatDelta(cmp.visitsDeltaPct, true)}
          <span class="muted">Neutral ${formatDuration(todayAgg.neutralMs)}</span>
        </div>
      </article>
    </section>

    <section class="charts-row">
      <article class="card chart-card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Today's Hourly Browsing Activity</h2>
            <p class="card-subtitle">Active time distributed across local hours</p>
          </div>
          <div class="legend-inline">
            <span class="legend-item"><span class="legend-swatch" style="background:var(--prod-chart);"></span>Productive</span>
            <span class="legend-item"><span class="legend-swatch" style="background:var(--neutral-base);"></span>Neutral</span>
            <span class="legend-item"><span class="legend-swatch" style="background:var(--unprod-chart);"></span>Unproductive</span>
          </div>
        </div>
        <div id="dash-hourly-chart"></div>
      </article>

      <article class="card chart-card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Productivity Split</h2>
            <p class="card-subtitle">Hover segments to inspect share</p>
          </div>
        </div>
        <div id="dash-donut-chart"></div>
      </article>
    </section>

    <section class="lists-row">
      <article class="card list-card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Top Websites by Time Spent</h2>
            <p class="card-subtitle">Click a domain for details or change category inline</p>
          </div>
          <button type="button" class="btn btn-sm btn-ghost" data-jump-route="analytics">View all</button>
        </div>
        <div class="site-list" id="dash-top-time-list">
          ${renderDashboardSiteRows(topByTime, maxTimeSite, 'time')}
        </div>
      </article>

      <article class="card list-card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Most Visited Websites</h2>
            <p class="card-subtitle">Ranked by total tab visits today</p>
          </div>
          <button type="button" class="btn btn-sm btn-ghost" data-jump-route="analytics">View all</button>
        </div>
        <div class="site-list" id="dash-top-visits-list">
          ${renderDashboardSiteRows(topByVisits, maxVisitSite, 'visits')}
        </div>
      </article>
    </section>
  `;

  renderStackedBarChart(document.getElementById('dash-hourly-chart'), {
    items: todayAgg.hourlySeries,
    mode: 'hourly',
    height: 245
  });

  renderDonutChart(document.getElementById('dash-donut-chart'), todayAgg);

  document.getElementById('dash-refresh-btn')?.addEventListener('click', async () => {
    await loadAllState({ flushFirst: true });
    renderCurrentView();
    showToast('Activity synced');
  });

  bindFaviconFallbacks(root);
}

function renderDashboardSiteRows(sites, maxVal, metricMode) {
  if (!sites || sites.length === 0) {
    return `
      <div class="empty-state" style="padding:28px 12px;">
        <div class="empty-state-title">No websites visited today</div>
        <p class="empty-state-desc">Once you open websites in Chrome, Tempo records visits and duration automatically.</p>
      </div>`;
  }

  return sites.map((site, idx) => {
    const val = metricMode === 'visits' ? site.visits : site.timeMs;
    const barPct = Math.max(4, Math.round((val / Math.max(1, maxVal)) * 100));
    const pol = site.category.polarity;
    const visitLabel = `${site.visits} ${site.visits === 1 ? 'visit' : 'visits'}`;
    const primaryStat = metricMode === 'visits' ? visitLabel : formatDuration(site.timeMs);
    const secondaryStat = metricMode === 'visits' ? formatDuration(site.timeMs) : visitLabel;

    return `
      <div class="site-row">
        <span class="site-rank">${idx + 1}</span>
        ${renderSiteAvatarHtml(site.domain, 'md')}
        <div class="site-main" data-action="open-drawer" data-domain="${escapeHtml(site.domain)}">
          <div class="site-name-line">
            <button type="button" class="site-domain-btn" data-action="open-drawer" data-domain="${escapeHtml(site.domain)}">${escapeHtml(site.domain)}</button>
          </div>
          <div class="site-bar-line">
            <div class="prop-bar-track">
              <div class="prop-bar-fill prop-bar-fill--${escapeHtml(pol)}" style="width:${barPct}%;"></div>
            </div>
          </div>
        </div>
        <div class="site-right">
          ${renderInlineCategorySelect(site.domain, site.category)}
          <div class="site-metric">
            <span>${primaryStat}</span>
            <span class="site-metric-sub">${secondaryStat}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// ============================================================================
// View 2: Website Analytics
// ============================================================================

function getKeysForAnalyticsRange(range) {
  const todayKey = toDateKey();
  if (range === 'today') return [todayKey];
  if (range === '7d') return getLastNDaysKeys(todayKey, 7);
  if (range === '30d') return getLastNDaysKeys(todayKey, 30);
  // all time
  return state.dayKeys.length > 0 ? state.dayKeys : [todayKey];
}

function getFilteredAnalyticsSites() {
  const keys = getKeysForAnalyticsRange(state.analyticsRange);
  const agg = aggregatePeriod(state.daysMap, keys, state.customRules, state.customCategories);

  const q = state.analyticsSearch.trim().toLowerCase();
  let list = agg.sites.filter((s) => {
    if (state.analyticsPolarity !== 'all' && s.category.polarity !== state.analyticsPolarity) {
      return false;
    }
    if (q && !s.domain.toLowerCase().includes(q) && !s.category.categoryName.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  if (state.analyticsSort === 'visits') {
    list.sort((a, b) => b.visits - a.visits || b.timeMs - a.timeMs);
  } else if (state.analyticsSort === 'avg') {
    list.sort((a, b) => b.avgSessionMs - a.avgSessionMs || b.timeMs - a.timeMs);
  } else if (state.analyticsSort === 'recent') {
    list.sort((a, b) => b.lastVisited - a.lastVisited);
  } else {
    list.sort((a, b) => b.timeMs - a.timeMs || b.visits - a.visits);
  }

  return { agg, sites: list };
}

function renderAnalyticsView(root) {
  const { agg, sites } = getFilteredAnalyticsSites();
  const maxSiteMs = Math.max(1, ...sites.map((s) => s.timeMs));
  const nowMs = Date.now();

  root.innerHTML = `
    <div class="page-header">
      <div class="page-title-group">
        <h1 class="page-title">Website Analytics</h1>
        <p class="page-subtitle">Ranked domains · ${sites.length} shown · Total ${formatDuration(agg.totalMs)} across ${agg.totalVisits} visits</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn" id="analytics-export-csv-btn">${icon('download', 14)}<span>Export CSV</span></button>
      </div>
    </div>

    <div class="card filter-toolbar">
      <div class="filter-group">
        <div class="segmented" role="group" aria-label="Timeframe filter">
          ${[
            ['today', 'Today'],
            ['7d', '7 Days'],
            ['30d', '30 Days'],
            ['all', 'All Time']
          ].map(([val, lbl]) => `<button type="button" class="segmented-btn ${state.analyticsRange === val ? 'is-active' : ''}" data-analytics-range="${val}">${lbl}</button>`).join('')}
        </div>

        <div class="segmented" role="group" aria-label="Polarity filter">
          ${[
            ['all', 'All'],
            ['productive', 'Productive'],
            ['unproductive', 'Unproductive'],
            ['neutral', 'Neutral']
          ].map(([val, lbl]) => `<button type="button" class="segmented-btn ${state.analyticsPolarity === val ? 'is-active' : ''}" data-analytics-polarity="${val}">${lbl}</button>`).join('')}
        </div>
      </div>

      <div class="filter-group">
        <div class="search-field">
          ${icon('search', 14)}
          <input id="analytics-search-input" class="input" type="search" placeholder="Search domain or category..." value="${escapeHtml(state.analyticsSearch)}" />
        </div>
        <select id="analytics-sort-select" class="select" aria-label="Sort websites by">
          <option value="time" ${state.analyticsSort === 'time' ? 'selected' : ''}>Sort: Time Spent</option>
          <option value="visits" ${state.analyticsSort === 'visits' ? 'selected' : ''}>Sort: Visit Count</option>
          <option value="avg" ${state.analyticsSort === 'avg' ? 'selected' : ''}>Sort: Avg / Visit</option>
          <option value="recent" ${state.analyticsSort === 'recent' ? 'selected' : ''}>Sort: Last Visited</option>
        </select>
      </div>
    </div>

    <div class="card table-card">
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:46px;">#</th>
              <th>Website</th>
              <th>Category</th>
              <th>Time Spent</th>
              <th style="text-align:right;">Visits</th>
              <th style="text-align:right;">Avg / Visit</th>
              <th style="text-align:right;">Last Visited</th>
            </tr>
          </thead>
          <tbody id="analytics-tbody">
            ${sites.length === 0 ? `
              <tr>
                <td colspan="7">
                  <div class="empty-state">
                    <div class="empty-state-title">No matching websites</div>
                    <p class="empty-state-desc">Try clearing the search query or switching to a wider timeframe.</p>
                  </div>
                </td>
              </tr>
            ` : sites.map((site, idx) => {
              const barPct = Math.max(3, Math.round((site.timeMs / maxSiteMs) * 100));
              return `
                <tr>
                  <td class="mono muted">${idx + 1}</td>
                  <td>
                    <div class="table-site-cell">
                      ${renderSiteAvatarHtml(site.domain, 'md')}
                      <div class="table-site-info">
                        <button type="button" class="site-domain-btn" data-action="open-drawer" data-domain="${escapeHtml(site.domain)}">${escapeHtml(site.domain)}</button>
                        ${site.lastTitle ? `<div class="table-site-title" title="${escapeHtml(site.lastTitle)}">${escapeHtml(site.lastTitle)}</div>` : ''}
                      </div>
                    </div>
                  </td>
                  <td>${renderInlineCategorySelect(site.domain, site.category)}</td>
                  <td class="time-bar-cell">
                    <div class="time-bar-top">
                      <span class="mono" style="font-weight:600;">${formatDuration(site.timeMs)}</span>
                      <span class="mono muted" style="font-size:11.5px;">${site.sharePct.toFixed(1)}%</span>
                    </div>
                    <div class="prop-bar-track">
                      <div class="prop-bar-fill prop-bar-fill--${escapeHtml(site.category.polarity)}" style="width:${barPct}%;"></div>
                    </div>
                  </td>
                  <td class="mono" style="text-align:right;">${site.visits}</td>
                  <td class="mono secondary" style="text-align:right;">${formatDuration(site.avgSessionMs)}</td>
                  <td class="muted" style="text-align:right;white-space:nowrap;">${formatRelativeTime(site.lastVisited, nowMs)}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  root.querySelectorAll('[data-analytics-range]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.analyticsRange = btn.dataset.analyticsRange;
      renderAnalyticsView(root);
    });
  });

  root.querySelectorAll('[data-analytics-polarity]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.analyticsPolarity = btn.dataset.analyticsPolarity;
      renderAnalyticsView(root);
    });
  });

  const searchInput = document.getElementById('analytics-search-input');
  searchInput?.addEventListener('input', (evt) => {
    state.analyticsSearch = evt.target.value;
    const pos = evt.target.selectionStart;
    renderAnalyticsView(root);
    const nextInput = document.getElementById('analytics-search-input');
    if (nextInput) {
      nextInput.focus();
      if (pos !== null) nextInput.setSelectionRange(pos, pos);
    }
  });

  document.getElementById('analytics-sort-select')?.addEventListener('change', (evt) => {
    state.analyticsSort = evt.target.value;
    renderAnalyticsView(root);
  });

  document.getElementById('analytics-export-csv-btn')?.addEventListener('click', () => {
    const csv = serializeSitesToCsv(sites);
    downloadTextFile(`tempo-analytics-${state.analyticsRange}-${toDateKey()}.csv`, csv, 'text/csv;charset=utf-8;');
    showToast(`Exported ${sites.length} websites to CSV`);
  });

  bindFaviconFallbacks(root);
}

// ============================================================================
// View 3: Visual Reports
// ============================================================================

function renderReportsView(root) {
  const keys = getLastNDaysKeys(toDateKey(), state.reportsRange);
  const agg = aggregatePeriod(state.daysMap, keys, state.customRules, state.customCategories);
  const dowStats = computeDayOfWeekStats(agg.dailySeries);
  const insights = computeInsights(agg, dowStats);

  root.innerHTML = `
    <div class="page-header">
      <div class="page-title-group">
        <h1 class="page-title">Visual Reports &amp; Trends</h1>
        <p class="page-subtitle">Last ${state.reportsRange} days · Total ${formatDuration(agg.totalMs)} · Focus Score ${agg.focusScore !== null ? `${agg.focusScore}%` : '—'}</p>
      </div>
      <div class="page-actions">
        <div class="segmented" role="group" aria-label="Report range">
          ${[7, 14, 30].map((d) => `<button type="button" class="segmented-btn ${state.reportsRange === d ? 'is-active' : ''}" data-report-days="${d}">${d} Days</button>`).join('')}
        </div>
        <button type="button" class="btn" id="reports-trend-toggle">
          ${state.reportsShowTrend ? 'Hide Focus Line' : 'Overlay Focus %'}
        </button>
      </div>
    </div>

    <section class="insights-grid">
      <article class="card insight-card">
        <div class="insight-label">Peak Focus Window</div>
        <div class="insight-value">${escapeHtml(insights.peakFocusHour)}</div>
        <div class="insight-detail">${escapeHtml(insights.peakFocusHourDetail)}</div>
      </article>
      <article class="card insight-card">
        <div class="insight-label">Daily Browsing Average</div>
        <div class="insight-value mono">${escapeHtml(insights.avgDailyFormatted)}</div>
        <div class="insight-detail">Across ${insights.activeDaysCount} active days</div>
      </article>
      <article class="card insight-card">
        <div class="insight-label">Most Focused Weekday</div>
        <div class="insight-value">${escapeHtml(insights.mostFocusedDay)}</div>
        <div class="insight-detail">${escapeHtml(insights.mostFocusedDayDetail)}</div>
      </article>
      <article class="card insight-card">
        <div class="insight-label">Top Productive &amp; Top Sink</div>
        <div class="insight-value" style="font-size:14px;">
          <span style="color:#6EE7B7;">${escapeHtml(insights.topProductiveSite)}</span>
          <span class="muted"> / </span>
          <span style="color:#FDA4AF;">${escapeHtml(insights.topDistractionSite)}</span>
        </div>
        <div class="insight-detail">${escapeHtml(insights.topProductiveSiteDetail)} vs ${escapeHtml(insights.topDistractionSiteDetail)}</div>
      </article>
    </section>

    <section class="card chart-card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Daily Productive vs. Unproductive Habits</h2>
          <p class="card-subtitle">Click any day bar to inspect that day in Activity History</p>
        </div>
        <div class="legend-inline">
          <span class="legend-item"><span class="legend-swatch" style="background:var(--prod-chart);"></span>Productive</span>
          <span class="legend-item"><span class="legend-swatch" style="background:var(--neutral-base);"></span>Neutral</span>
          <span class="legend-item"><span class="legend-swatch" style="background:var(--unprod-chart);"></span>Unproductive</span>
          ${state.reportsShowTrend ? '<span class="legend-item"><span class="legend-swatch" style="background:var(--accent-sky);"></span>Focus %</span>' : ''}
        </div>
      </div>
      <div id="reports-daily-chart"></div>
    </section>

    <section class="reports-two-col">
      <article class="card chart-card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Weekly Day-of-Week Averages</h2>
            <p class="card-subtitle">Average productive vs. distracted time (Mon–Sun)</p>
          </div>
          <div class="legend-inline">
            <span class="legend-item"><span class="legend-swatch" style="background:var(--prod-chart);"></span>Productive</span>
            <span class="legend-item"><span class="legend-swatch" style="background:var(--unprod-chart);"></span>Distracted</span>
          </div>
        </div>
        <div id="reports-dow-chart"></div>
      </article>

      <article class="card chart-card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Time by Category</h2>
            <p class="card-subtitle">Ranked category breakdown over the last ${state.reportsRange} days</p>
          </div>
        </div>
        <div id="reports-category-bars"></div>
      </article>
    </section>
  `;

  renderStackedBarChart(document.getElementById('reports-daily-chart'), {
    items: agg.dailySeries,
    mode: 'daily',
    showTrendLine: state.reportsShowTrend,
    height: 265,
    onBarClick: (dateKey) => {
      state.route = 'history';
      state.historyGranularity = 'day';
      state.historyAnchorDate = dateKey;
      renderSidebarChrome();
      renderCurrentView();
    }
  });

  renderDayOfWeekChart(document.getElementById('reports-dow-chart'), dowStats);
  renderCategoryBars(document.getElementById('reports-category-bars'), agg.byCategory);

  root.querySelectorAll('[data-report-days]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.reportsRange = Number(btn.dataset.reportDays);
      renderReportsView(root);
    });
  });

  document.getElementById('reports-trend-toggle')?.addEventListener('click', () => {
    state.reportsShowTrend = !state.reportsShowTrend;
    renderReportsView(root);
  });
}

// ============================================================================
// View 4: Activity History (Day / Week / Month)
// ============================================================================

function renderHistoryView(root) {
  const todayKey = toDateKey();
  let periodLabel = '';
  let keys = [];
  let chartMode = 'daily';
  let monthMeta = null;

  if (state.historyGranularity === 'day') {
    keys = [state.historyAnchorDate];
    periodLabel = formatDateLabel(state.historyAnchorDate, todayKey);
    chartMode = 'hourly';
  } else if (state.historyGranularity === 'week') {
    const week = getWeekRange(state.historyAnchorDate);
    keys = week.keys;
    periodLabel = week.label;
    chartMode = 'daily';
  } else {
    monthMeta = getMonthRange(state.historyMonthYear, state.historyMonthIndex);
    keys = monthMeta.keys;
    periodLabel = monthMeta.label;
    chartMode = 'daily';
  }

  const agg = aggregatePeriod(state.daysMap, keys, state.customRules, state.customCategories);
  const maxSiteMs = Math.max(1, ...agg.sites.map((s) => s.timeMs));

  root.innerHTML = `
    <div class="page-header">
      <div class="page-title-group">
        <h1 class="page-title">Activity History</h1>
        <p class="page-subtitle">Browse detailed logs by day, week, or calendar month</p>
      </div>
      <div class="page-actions">
        <div class="segmented" role="group" aria-label="History granularity">
          ${[
            ['day', 'Day'],
            ['week', 'Week'],
            ['month', 'Month']
          ].map(([g, lbl]) => `<button type="button" class="segmented-btn ${state.historyGranularity === g ? 'is-active' : ''}" data-history-gran="${g}">${lbl}</button>`).join('')}
        </div>

        <div class="history-nav">
          <button type="button" class="icon-btn" id="hist-prev-btn" aria-label="Previous period">${icon('chevronLeft', 16)}</button>
          <span class="history-label">${escapeHtml(periodLabel)}</span>
          <button type="button" class="icon-btn" id="hist-next-btn" aria-label="Next period">${icon('chevronRight', 16)}</button>
          ${state.historyGranularity === 'day'
            ? `<input type="date" id="hist-date-picker" class="input" value="${escapeHtml(state.historyAnchorDate)}" max="${escapeHtml(todayKey)}" aria-label="Pick date" />`
            : ''}
          <button type="button" class="btn btn-sm" id="hist-today-btn">Today</button>
        </div>
      </div>
    </div>

    <section class="kpi-grid">
      <article class="card kpi-card">
        <div class="kpi-label"><span>Period Total</span><span class="muted mono">${agg.uniqueDomains} sites</span></div>
        <div class="kpi-value">${formatDuration(agg.totalMs)}</div>
      </article>
      <article class="card kpi-card">
        <div class="kpi-label"><span>Productive</span><span class="mono" style="color:#6EE7B7;">${agg.productiveSharePct.toFixed(0)}%</span></div>
        <div class="kpi-value kpi-value--prod">${formatDuration(agg.productiveMs)}</div>
      </article>
      <article class="card kpi-card">
        <div class="kpi-label"><span>Unproductive</span><span class="mono" style="color:#FDA4AF;">${agg.unproductiveSharePct.toFixed(0)}%</span></div>
        <div class="kpi-value kpi-value--unprod">${formatDuration(agg.unproductiveMs)}</div>
      </article>
      <article class="card kpi-card">
        <div class="kpi-label"><span>Focus Score</span><span class="muted mono">${agg.totalVisits} visits</span></div>
        <div class="kpi-value">${agg.focusScore !== null ? `${agg.focusScore}%` : '—'}</div>
      </article>
    </section>

    <section class="card chart-card" style="margin-bottom:18px;">
      <div class="card-header">
        <div>
          <h2 class="card-title">${state.historyGranularity === 'day' ? 'Hourly Breakdown' : 'Daily Breakdown'}</h2>
          <p class="card-subtitle">${state.historyGranularity === 'day' ? 'Time spent across 24 hours' : 'Click any bar to inspect that day'}</p>
        </div>
        <div class="legend-inline">
          <span class="legend-item"><span class="legend-swatch" style="background:var(--prod-chart);"></span>Productive</span>
          <span class="legend-item"><span class="legend-swatch" style="background:var(--neutral-base);"></span>Neutral</span>
          <span class="legend-item"><span class="legend-swatch" style="background:var(--unprod-chart);"></span>Unproductive</span>
        </div>
      </div>
      <div id="hist-main-chart"></div>
    </section>

    ${state.historyGranularity === 'month' && monthMeta ? `
      <section class="card chart-card" style="margin-bottom:18px;">
        <div class="card-header">
          <div>
            <h2 class="card-title">Monthly Productivity Calendar</h2>
            <p class="card-subtitle">Click any calendar day tile to open its hourly log</p>
          </div>
        </div>
        <div class="month-heatmap-grid">
          ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="month-weekday-head">${d}</div>`).join('')}
          ${Array.from({ length: monthMeta.firstWeekdayMon0 }, () => '<div class="month-day-cell is-empty"></div>').join('')}
          ${agg.dailySeries.map((day) => {
            const dayNum = Number(day.dateKey.slice(8));
            const total = day.totalMs || 0;
            const prodW = total > 0 ? Math.round((day.productiveMs / total) * 100) : 0;
            const unprodW = total > 0 ? Math.round((day.unproductiveMs / total) * 100) : 0;
            const neutW = Math.max(0, 100 - prodW - unprodW);
            const activeBorder = day.dateKey === todayKey ? 'border-color: var(--accent-sky);' : '';
            return `
              <button type="button" class="month-day-cell" style="${activeBorder}" data-cal-day="${escapeHtml(day.dateKey)}">
                <span class="month-day-num">${dayNum}</span>
                <span class="month-day-time">${total > 0 ? formatDuration(total) : '—'}</span>
                <span class="month-day-bar">
                  ${total > 0 ? `
                    <span style="width:${prodW}%;background:var(--prod-chart);"></span>
                    <span style="width:${neutW}%;background:var(--neutral-base);"></span>
                    <span style="width:${unprodW}%;background:var(--unprod-chart);"></span>
                  ` : ''}
                </span>
              </button>
            `;
          }).join('')}
        </div>
      </section>
    ` : ''}

    <section class="card list-card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Websites Visited (${agg.sites.length})</h2>
          <p class="card-subtitle">Activity recorded during ${escapeHtml(periodLabel)}</p>
        </div>
      </div>
      <div class="site-list">
        ${agg.sites.length === 0 ? `
          <div class="empty-state">
            <div class="empty-state-title">No activity recorded for this period</div>
            <p class="empty-state-desc">Try selecting another day, week, or month above.</p>
          </div>
        ` : agg.sites.map((site, idx) => renderDashboardSiteRows([site], maxSiteMs, 'time').replace('>1<', `>${idx + 1}<`)).join('')}
      </div>
    </section>
  `;

  renderStackedBarChart(document.getElementById('hist-main-chart'), {
    items: chartMode === 'hourly' ? agg.hourlySeries : agg.dailySeries,
    mode: chartMode,
    height: 245,
    onBarClick: chartMode === 'daily' ? (dateKey) => {
      state.historyGranularity = 'day';
      state.historyAnchorDate = dateKey;
      renderHistoryView(root);
    } : null
  });

  root.querySelectorAll('[data-history-gran]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.historyGranularity = btn.dataset.historyGran;
      if (state.historyGranularity === 'month') {
        const d = parseDateKey(state.historyAnchorDate);
        state.historyMonthYear = d.getFullYear();
        state.historyMonthIndex = d.getMonth();
      }
      renderHistoryView(root);
    });
  });

  const shiftPeriod = (dir) => {
    if (state.historyGranularity === 'day') {
      state.historyAnchorDate = addDays(state.historyAnchorDate, dir);
    } else if (state.historyGranularity === 'week') {
      state.historyAnchorDate = addDays(state.historyAnchorDate, dir * 7);
    } else {
      const next = new Date(state.historyMonthYear, state.historyMonthIndex + dir, 1);
      state.historyMonthYear = next.getFullYear();
      state.historyMonthIndex = next.getMonth();
    }
    renderHistoryView(root);
  };

  document.getElementById('hist-prev-btn')?.addEventListener('click', () => shiftPeriod(-1));
  document.getElementById('hist-next-btn')?.addEventListener('click', () => shiftPeriod(1));
  document.getElementById('hist-today-btn')?.addEventListener('click', () => {
    const now = new Date();
    state.historyAnchorDate = toDateKey(now);
    state.historyMonthYear = now.getFullYear();
    state.historyMonthIndex = now.getMonth();
    renderHistoryView(root);
  });

  document.getElementById('hist-date-picker')?.addEventListener('change', (evt) => {
    if (evt.target.value) {
      state.historyAnchorDate = evt.target.value;
      renderHistoryView(root);
    }
  });

  root.querySelectorAll('[data-cal-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.historyGranularity = 'day';
      state.historyAnchorDate = btn.dataset.calDay;
      renderHistoryView(root);
    });
  });

  bindFaviconFallbacks(root);
}

// ============================================================================
// View 5: Categories & Rules
// ============================================================================

function renderCategoriesView(root) {
  const allCats = getAllCategories(state.customCategories);
  const customDomainEntries = Object.entries(state.customRules.domains || {}).sort((a, b) => a[0].localeCompare(b[0]));
  const patternRules = state.customRules.patterns || [];

  const builtInAll = getBuiltInRulesList(state.customCategories);
  const q = state.builtInSearch.trim().toLowerCase();
  const filteredBuiltIn = builtInAll.filter((r) => {
    if (state.builtInPolarity !== 'all' && r.polarity !== state.builtInPolarity) return false;
    if (q && !r.domain.includes(q) && !r.categoryName.toLowerCase().includes(q)) return false;
    return true;
  });

  root.innerHTML = `
    <div class="page-header">
      <div class="page-title-group">
        <h1 class="page-title">Categories &amp; Classification Rules</h1>
        <p class="page-subtitle">Customize how websites are categorized — updates every historical report immediately</p>
      </div>
    </div>

    <div class="card panel" style="margin-bottom:18px;">
      <div class="card-header">
        <div>
          <h2 class="card-title">Add Website or Wildcard Rule</h2>
          <p class="card-subtitle">Supports exact domains (e.g. myportal.com) or wildcards (*.edu, *.reddit.com, docs.*)</p>
        </div>
      </div>
      <form id="add-rule-form" class="form-grid">
        <div class="field">
          <label class="field-label" for="rule-pattern-input">Domain or Pattern</label>
          <input id="rule-pattern-input" class="input" type="text" placeholder="e.g. youtube.com or *.edu" required />
        </div>
        <div class="field">
          <label class="field-label" for="rule-polarity-select">Productivity Polarity</label>
          <select id="rule-polarity-select" class="select">
            <option value="productive" ${state.ruleFormPolarity === 'productive' ? 'selected' : ''}>Productive</option>
            <option value="unproductive" ${state.ruleFormPolarity === 'unproductive' ? 'selected' : ''}>Unproductive</option>
            <option value="neutral" ${state.ruleFormPolarity === 'neutral' ? 'selected' : ''}>Neutral</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="rule-category-select">Category Label</label>
          <select id="rule-category-select" class="select">
            ${buildCategoryOptionsHtml(null, state.ruleFormPolarity)}
          </select>
        </div>
        <button type="submit" class="btn btn-primary">${icon('plus', 14)}<span>Save Rule</span></button>
      </form>
    </div>

    <div class="two-col-settings">
      <section class="card panel">
        <div class="card-header">
          <div>
            <h2 class="card-title">Custom Overrides &amp; Patterns (${customDomainEntries.length + patternRules.length})</h2>
            <p class="card-subtitle">Overrides always take priority over built-in rules</p>
          </div>
        </div>
        <div class="rule-list">
          ${customDomainEntries.length === 0 && patternRules.length === 0 ? `
            <div class="empty-state" style="padding:24px 12px;">
              <div class="empty-state-title">No custom rules yet</div>
              <p class="empty-state-desc">Add a rule above or change any website's category directly in Analytics.</p>
            </div>
          ` : `
            ${patternRules.map((rule) => {
              const cat = allCats[rule.categoryId] || allCats.uncategorized;
              return `
                <div class="rule-item">
                  <div class="rule-item-left">
                    <span class="polarity-badge polarity-badge--${escapeHtml(rule.polarity)}">Pattern</span>
                    <span class="rule-domain">${escapeHtml(rule.pattern)}</span>
                  </div>
                  <div style="display:flex;align-items:center;gap:10px;">
                    <span class="secondary" style="font-size:12px;">${escapeHtml(cat.name)}</span>
                    <button type="button" class="icon-btn" data-remove-pattern="${escapeHtml(rule.id)}" aria-label="Delete rule">${icon('trash', 14)}</button>
                  </div>
                </div>
              `;
            }).join('')}
            ${customDomainEntries.map(([dom, rule]) => {
              const cat = allCats[rule.categoryId] || allCats.uncategorized;
              return `
                <div class="rule-item">
                  <div class="rule-item-left">
                    <span class="polarity-badge polarity-badge--${escapeHtml(rule.polarity)}">${escapeHtml(POLARITY_META[rule.polarity]?.label || rule.polarity)}</span>
                    <span class="rule-domain">${escapeHtml(dom)}</span>
                  </div>
                  <div style="display:flex;align-items:center;gap:10px;">
                    <span class="secondary" style="font-size:12px;">${escapeHtml(cat.name)}</span>
                    <button type="button" class="icon-btn" data-remove-domain-rule="${escapeHtml(dom)}" aria-label="Remove override">${icon('trash', 14)}</button>
                  </div>
                </div>
              `;
            }).join('')}
          `}
        </div>
      </section>

      <section class="card panel">
        <div class="card-header">
          <div>
            <h2 class="card-title">Custom Categories (${state.customCategories.length})</h2>
            <p class="card-subtitle">Create personalized groups like "Thesis Research" or "Client Work"</p>
          </div>
        </div>
        <form id="add-cat-form" style="display:flex;flex-direction:column;gap:12px;margin-bottom:16px;">
          <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:10px;">
            <div class="field">
              <label class="field-label" for="new-cat-name">Category Name</label>
              <input id="new-cat-name" class="input" type="text" maxlength="32" placeholder="e.g. Exam Prep" required />
            </div>
            <div class="field">
              <label class="field-label" for="new-cat-polarity">Polarity</label>
              <select id="new-cat-polarity" class="select">
                <option value="productive" ${state.newCatPolarity === 'productive' ? 'selected' : ''}>Productive</option>
                <option value="unproductive" ${state.newCatPolarity === 'unproductive' ? 'selected' : ''}>Unproductive</option>
                <option value="neutral" ${state.newCatPolarity === 'neutral' ? 'selected' : ''}>Neutral</option>
              </select>
            </div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div class="swatch-row" role="radiogroup" aria-label="Category color">
              ${CUSTOM_CATEGORY_COLORS.map((hex) => `
                <button type="button" class="swatch-btn ${state.newCatColor === hex ? 'is-selected' : ''}" data-pick-color="${hex}" style="background:${hex};" aria-label="Color ${hex}"></button>
              `).join('')}
            </div>
            <button type="submit" class="btn">${icon('plus', 14)}<span>Create Category</span></button>
          </div>
        </form>

        <div class="rule-list">
          ${state.customCategories.length === 0 ? `
            <div class="muted" style="font-size:12.5px;padding:6px 0;">No custom categories created yet.</div>
          ` : state.customCategories.map((cat) => `
            <div class="rule-item">
              <div class="rule-item-left">
                <span class="cat-color-dot" style="width:10px;height:10px;background:${escapeHtml(cat.color)};"></span>
                <span style="font-weight:500;">${escapeHtml(cat.name)}</span>
                <span class="polarity-badge polarity-badge--${escapeHtml(cat.polarity)}">${escapeHtml(POLARITY_META[cat.polarity]?.label || cat.polarity)}</span>
              </div>
              <button type="button" class="icon-btn" data-remove-custom-cat="${escapeHtml(cat.id)}" aria-label="Delete custom category">${icon('trash', 14)}</button>
            </div>
          `).join('')}
        </div>
      </section>
    </div>

    <section class="card panel">
      <div class="card-header">
        <div>
          <h2 class="card-title">Built-In Categorization Directory (${builtInAll.length} domains)</h2>
          <p class="card-subtitle">Default automatic classifications — override any domain below</p>
        </div>
        <div class="filter-group">
          <div class="segmented">
            ${[
              ['all', 'All'],
              ['productive', 'Productive'],
              ['unproductive', 'Unproductive'],
              ['neutral', 'Neutral']
            ].map(([val, lbl]) => `<button type="button" class="segmented-btn ${state.builtInPolarity === val ? 'is-active' : ''}" data-builtin-polarity="${val}">${lbl}</button>`).join('')}
          </div>
          <div class="search-field">
            ${icon('search', 14)}
            <input id="builtin-search-input" class="input" type="search" placeholder="Filter built-in domains..." value="${escapeHtml(state.builtInSearch)}" />
          </div>
        </div>
      </div>

      <div class="table-scroll" style="max-height:360px;overflow-y:auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th>Domain</th>
              <th>Effective Classification</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            ${filteredBuiltIn.slice(0, 80).map((item) => {
              const eff = categorizeDomain(item.domain, state.customRules, state.customCategories);
              const isOverridden = eff.source === 'custom-domain' || eff.source === 'custom-pattern';
              return `
                <tr>
                  <td class="mono">${escapeHtml(item.domain)}</td>
                  <td>${renderInlineCategorySelect(item.domain, eff)}</td>
                  <td class="muted" style="font-size:12px;">${isOverridden ? 'Custom override' : 'Built-in'}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  document.getElementById('rule-polarity-select')?.addEventListener('change', (evt) => {
    state.ruleFormPolarity = evt.target.value;
    const catSelect = document.getElementById('rule-category-select');
    if (catSelect) catSelect.innerHTML = buildCategoryOptionsHtml(null, state.ruleFormPolarity);
  });

  document.getElementById('add-rule-form')?.addEventListener('submit', async (evt) => {
    evt.preventDefault();
    const patternRaw = document.getElementById('rule-pattern-input').value;
    const clean = normalizeDomainInput(patternRaw);
    if (!clean) return;
    const polarity = document.getElementById('rule-polarity-select').value;
    const categoryId = document.getElementById('rule-category-select').value;

    if (clean.includes('*')) {
      state.customRules = await storage.addPatternRule(clean, polarity, categoryId);
      showToast(`Added pattern rule ${clean}`);
    } else {
      state.customRules = await storage.setDomainOverride(clean, polarity, categoryId);
      showToast(`Saved rule for ${clean}`);
    }
    renderCategoriesView(root);
  });

  root.querySelectorAll('[data-pick-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.newCatColor = btn.dataset.pickColor;
      root.querySelectorAll('[data-pick-color]').forEach((b) => {
        b.classList.toggle('is-selected', b.dataset.pickColor === state.newCatColor);
      });
    });
  });

  document.getElementById('add-cat-form')?.addEventListener('submit', async (evt) => {
    evt.preventDefault();
    const name = document.getElementById('new-cat-name').value.trim();
    const polarity = document.getElementById('new-cat-polarity').value;
    if (!name) return;
    const res = await storage.addCustomCategory({ name, polarity, color: state.newCatColor });
    state.customCategories = res.categories;
    showToast(`Created category "${name}"`);
    renderCategoriesView(root);
  });

  root.querySelectorAll('[data-remove-pattern]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      state.customRules = await storage.removePatternRule(btn.dataset.removePattern);
      showToast('Pattern rule removed');
      renderCategoriesView(root);
    });
  });

  root.querySelectorAll('[data-remove-domain-rule]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const dom = btn.dataset.removeDomainRule;
      state.customRules = await storage.removeDomainOverride(dom);
      showToast(`Removed override for ${dom}`);
      renderCategoriesView(root);
    });
  });

  root.querySelectorAll('[data-remove-custom-cat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      state.customCategories = await storage.removeCustomCategory(btn.dataset.removeCustomCat);
      state.customRules = await storage.getCustomRules();
      showToast('Custom category removed');
      renderCategoriesView(root);
    });
  });

  root.querySelectorAll('[data-builtin-polarity]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.builtInPolarity = btn.dataset.builtinPolarity;
      renderCategoriesView(root);
    });
  });

  document.getElementById('builtin-search-input')?.addEventListener('input', (evt) => {
    state.builtInSearch = evt.target.value;
    const pos = evt.target.selectionStart;
    renderCategoriesView(root);
    const next = document.getElementById('builtin-search-input');
    if (next) {
      next.focus();
      if (pos !== null) next.setSelectionRange(pos, pos);
    }
  });
}

// ============================================================================
// View 6: Settings & Privacy
// ============================================================================

async function renderSettingsView(root) {
  const stats = await storage.getStorageStats();
  const kbUsed = (stats.bytesUsed / 1024).toFixed(1);
  const s = state.settings;

  root.innerHTML = `
    <div class="page-header">
      <div class="page-title-group">
        <h1 class="page-title">Settings &amp; Local Privacy</h1>
        <p class="page-subtitle">All browsing activity stays exclusively on your device — never uploaded or shared</p>
      </div>
    </div>

    <section class="card panel" style="margin-bottom:18px;">
      <div class="card-header">
        <div>
          <h2 class="card-title">100% Local Privacy Architecture</h2>
          <p class="card-subtitle">Enforced structurally via Extension CSP (<code>connect-src 'none'</code>) — zero telemetry, zero remote servers</p>
        </div>
        <span class="polarity-badge polarity-badge--productive">${icon('shield', 13)}<span>Device-Only</span></span>
      </div>
      <div class="privacy-metrics">
        <div class="privacy-stat">
          <div class="privacy-stat-val">${kbUsed} KB</div>
          <div class="privacy-stat-lbl">Local Storage Used</div>
        </div>
        <div class="privacy-stat">
          <div class="privacy-stat-val">${stats.dayCount}</div>
          <div class="privacy-stat-lbl">Days Recorded</div>
        </div>
        <div class="privacy-stat">
          <div class="privacy-stat-val">${stats.domainCount}</div>
          <div class="privacy-stat-lbl">Unique Domains</div>
        </div>
        <div class="privacy-stat">
          <div class="privacy-stat-val">${stats.totalVisits}</div>
          <div class="privacy-stat-lbl">Tracked Visits</div>
        </div>
      </div>
    </section>

    <div class="two-col-settings">
      <section class="card panel">
        <div class="card-header">
          <h2 class="card-title">Tracking Preferences</h2>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-name">Automatic Tracking</div>
            <div class="setting-desc">Pause or resume recording active tab visits and duration</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="set-tracking-enabled" ${!s.paused ? 'checked' : ''} />
            <span class="switch-slider"></span>
          </label>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-name">Idle Detection Timeout</div>
            <div class="setting-desc">Pause counting when keyboard/mouse is inactive</div>
          </div>
          <select id="set-idle-timeout" class="select">
            ${[
              [30, '30 seconds'],
              [60, '60 seconds'],
              [120, '2 minutes'],
              [300, '5 minutes']
            ].map(([val, lbl]) => `<option value="${val}" ${Number(s.idleTimeoutSec) === val ? 'selected' : ''}>${lbl}</option>`).join('')}
          </select>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-name">Toolbar Status Badge</div>
            <div class="setting-desc">Show P / U indicator on the Chrome toolbar icon</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="set-show-badge" ${s.showBadge ? 'checked' : ''} />
            <span class="switch-slider"></span>
          </label>
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-name">Daily Productive Goal (minutes)</div>
            <div class="setting-desc">Target used on your Daily Dashboard progress bar</div>
          </div>
          <input id="set-prod-goal" class="input mono" type="number" min="15" max="960" step="15" value="${Number(s.dailyProductiveGoalMin) || 240}" style="width:96px;text-align:right;" />
        </div>

        <div class="setting-row">
          <div>
            <div class="setting-name">Daily Unproductive Limit (minutes)</div>
            <div class="setting-desc">Reference ceiling for distracting browsing</div>
          </div>
          <input id="set-unprod-limit" class="input mono" type="number" min="10" max="600" step="10" value="${Number(s.dailyUnproductiveLimitMin) || 90}" style="width:96px;text-align:right;" />
        </div>
      </section>

      <section class="card panel">
        <div class="card-header">
          <div>
            <h2 class="card-title">Excluded Domains &amp; Data Control</h2>
            <p class="card-subtitle">Domains listed here are never recorded</p>
          </div>
        </div>

        <form id="exclude-domain-form" style="display:flex;gap:8px;">
          <input id="exclude-domain-input" class="input" type="text" placeholder="e.g. localhost or mybank.com" style="flex:1;" />
          <button type="submit" class="btn">Exclude</button>
        </form>

        <div class="chip-list">
          ${s.excludedDomains.length === 0 ? '<span class="muted" style="font-size:12px;">No excluded domains configured.</span>' : s.excludedDomains.map((dom) => `
            <span class="chip">
              <span>${escapeHtml(dom)}</span>
              <button type="button" class="chip-remove" data-remove-excluded="${escapeHtml(dom)}" aria-label="Remove ${escapeHtml(dom)}">${icon('close', 12)}</button>
            </span>
          `).join('')}
        </div>

        <div style="margin-top:24px;padding-top:18px;border-top:1px solid var(--border-subtle);display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:13px;font-weight:600;">Backup &amp; Cleanup</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button type="button" class="btn" id="export-json-btn">${icon('download', 14)}<span>Export JSON Backup</span></button>
            <label class="btn" for="import-json-input" style="cursor:pointer;">${icon('upload', 14)}<span>Import JSON Backup</span></label>
            <input id="import-json-input" type="file" accept=".json,application/json" class="is-hidden" />
            <button type="button" class="btn" id="load-demo-btn">Load Sample Data</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;">
            <button type="button" class="btn btn-danger btn-sm" id="clear-today-btn">Clear Today's Logs</button>
            <button type="button" class="btn btn-danger btn-sm" id="clear-all-btn">Erase All Browsing Data</button>
          </div>
        </div>
      </section>
    </div>
  `;

  const savePartial = async (partial) => {
    state.settings = await storage.saveSettings(partial);
    await sendExtensionMessage({ type: RUNTIME_MESSAGES.UPDATE_SETTINGS, settings: partial });
    updateLiveStatusPanel();
  };

  document.getElementById('set-tracking-enabled')?.addEventListener('change', async (evt) => {
    const paused = !evt.target.checked;
    await savePartial({ paused });
    showToast(paused ? 'Tracking paused' : 'Tracking resumed');
  });

  document.getElementById('set-idle-timeout')?.addEventListener('change', async (evt) => {
    await savePartial({ idleTimeoutSec: Number(evt.target.value) });
    showToast('Idle timeout updated');
  });

  document.getElementById('set-show-badge')?.addEventListener('change', async (evt) => {
    await savePartial({ showBadge: evt.target.checked });
    showToast('Badge preference updated');
  });

  document.getElementById('set-prod-goal')?.addEventListener('change', async (evt) => {
    const val = Math.max(15, Math.min(960, Number(evt.target.value) || 240));
    await savePartial({ dailyProductiveGoalMin: val });
    showToast('Daily productive goal saved');
  });

  document.getElementById('set-unprod-limit')?.addEventListener('change', async (evt) => {
    const val = Math.max(10, Math.min(600, Number(evt.target.value) || 90));
    await savePartial({ dailyUnproductiveLimitMin: val });
    showToast('Daily unproductive limit saved');
  });

  document.getElementById('exclude-domain-form')?.addEventListener('submit', async (evt) => {
    evt.preventDefault();
    const val = document.getElementById('exclude-domain-input').value;
    if (!normalizeDomainInput(val)) return;
    state.settings = await storage.addExcludedDomain(val);
    await sendExtensionMessage({ type: RUNTIME_MESSAGES.UPDATE_SETTINGS, settings: { excludedDomains: state.settings.excludedDomains } });
    showToast(`Excluded ${normalizeDomainInput(val)}`);
    renderSettingsView(root);
  });

  root.querySelectorAll('[data-remove-excluded]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const dom = btn.dataset.removeExcluded;
      state.settings = await storage.removeExcludedDomain(dom);
      await sendExtensionMessage({ type: RUNTIME_MESSAGES.UPDATE_SETTINGS, settings: { excludedDomains: state.settings.excludedDomains } });
      showToast(`Removed ${dom} from exclusions`);
      renderSettingsView(root);
    });
  });

  document.getElementById('export-json-btn')?.addEventListener('click', async () => {
    const payload = await storage.exportAllData();
    downloadTextFile(`tempo-backup-${toDateKey()}.json`, JSON.stringify(payload, null, 2), 'application/json');
    showToast('Downloaded local JSON backup');
  });

  document.getElementById('import-json-input')?.addEventListener('change', async (evt) => {
    const file = evt.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await storage.importAllData(parsed);
      await loadAllState();
      renderSidebarChrome();
      renderSettingsView(root);
      showToast(`Imported ${res.importedDays} days from backup`);
    } catch (err) {
      showToast(`Import failed: ${err?.message || 'Invalid JSON'}`);
    }
  });

  document.getElementById('load-demo-btn')?.addEventListener('click', () => {
    openConfirmModal(
      'Load 30-Day Sample Dataset?',
      'This replaces current activity logs with 30 days of realistic sample browsing data so you can explore every chart and report.',
      async () => {
        await storage.loadDemoData();
        await loadAllState();
        renderSidebarChrome();
        renderSettingsView(root);
        showToast('Loaded 30-day sample dataset');
      }
    );
  });

  document.getElementById('clear-today-btn')?.addEventListener('click', () => {
    openConfirmModal(
      "Clear Today's Activity?",
      "This permanently removes today's website visit and duration logs from local storage.",
      async () => {
        await storage.clearDay(toDateKey());
        await loadAllState();
        renderSettingsView(root);
        showToast("Cleared today's activity");
      }
    );
  });

  document.getElementById('clear-all-btn')?.addEventListener('click', () => {
    openConfirmModal(
      'Erase All Browsing History?',
      'This permanently deletes all recorded daily browsing logs from this device. Custom rules and categories remain intact.',
      async () => {
        await storage.clearAllActivity();
        await loadAllState();
        renderSettingsView(root);
        showToast('All browsing activity erased');
      }
    );
  });
}

// ============================================================================
// Site Detail Slide-Over Drawer
// ============================================================================

function openSiteDrawer(domain) {
  if (!domain) return;
  state.drawerDomain = domain;
  renderDrawerContent(domain);
  const backdrop = document.getElementById('drawer-backdrop');
  const drawer = document.getElementById('site-drawer');
  backdrop?.classList.add('is-open');
  drawer?.classList.add('is-open');
  backdrop?.setAttribute('aria-hidden', 'false');
  drawer?.setAttribute('aria-hidden', 'false');
}

function closeSiteDrawer() {
  state.drawerDomain = null;
  const backdrop = document.getElementById('drawer-backdrop');
  const drawer = document.getElementById('site-drawer');
  backdrop?.classList.remove('is-open');
  drawer?.classList.remove('is-open');
  backdrop?.setAttribute('aria-hidden', 'true');
  drawer?.setAttribute('aria-hidden', 'true');
}

function renderDrawerContent(domain) {
  const keys14 = getLastNDaysKeys(toDateKey(), 14);
  const allKeys = state.dayKeys.length > 0 ? state.dayKeys : keys14;
  const hist = computeDomainHistory(domain, state.daysMap, allKeys);
  const hist14 = computeDomainHistory(domain, state.daysMap, keys14);
  const cat = categorizeDomain(domain, state.customRules, state.customCategories);
  const isExcluded = (state.settings?.excludedDomains || []).includes(domain);

  document.getElementById('drawer-avatar').innerHTML = renderSiteAvatarHtml(domain, 'lg');
  document.getElementById('drawer-domain').textContent = domain;
  document.getElementById('drawer-subtitle').textContent = hist.lastTitle || `Source: ${cat.source}`;

  const body = document.getElementById('drawer-body');
  body.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border-radius:var(--radius-md);background:var(--bg-surface-2);border:1px solid var(--border-subtle);">
      <div>
        <div class="muted" style="font-size:11.5px;">Category Classification</div>
        <div style="font-size:13px;font-weight:500;margin-top:2px;">${escapeHtml(POLARITY_META[cat.polarity]?.label || cat.polarity)}</div>
      </div>
      ${renderInlineCategorySelect(domain, cat)}
    </div>

    <div class="drawer-kpi-grid">
      <div class="drawer-kpi">
        <div class="muted" style="font-size:11.5px;">All-Time Tracked</div>
        <div class="mono" style="font-size:20px;font-weight:650;margin-top:4px;">${formatDuration(hist.totalMs)}</div>
      </div>
      <div class="drawer-kpi">
        <div class="muted" style="font-size:11.5px;">Total Visits</div>
        <div class="mono" style="font-size:20px;font-weight:650;margin-top:4px;">${hist.totalVisits}</div>
      </div>
      <div class="drawer-kpi">
        <div class="muted" style="font-size:11.5px;">Avg Session</div>
        <div class="mono" style="font-size:16px;font-weight:600;margin-top:4px;">${formatDuration(hist.avgSessionMs)}</div>
      </div>
      <div class="drawer-kpi">
        <div class="muted" style="font-size:11.5px;">Peak Hour</div>
        <div style="font-size:13px;font-weight:600;margin-top:5px;">${escapeHtml(hist.peakHourLabel)}</div>
      </div>
    </div>

    <div class="card" style="padding:14px;">
      <div class="card-header" style="margin-bottom:8px;">
        <h3 class="card-title">Last 14 Days Trend</h3>
        <span class="mono muted" style="font-size:12px;">${hist14.activeDays}/14 active days</span>
      </div>
      <div id="drawer-sparkline"></div>
    </div>

    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border-radius:var(--radius-md);background:var(--bg-surface-2);border:1px solid var(--border-subtle);">
      <div>
        <div style="font-size:13px;font-weight:500;">Exclude from Tracking</div>
        <div class="muted" style="font-size:12px;">Ignore future visits &amp; time on ${escapeHtml(domain)}</div>
      </div>
      <label class="switch">
        <input type="checkbox" id="drawer-exclude-toggle" ${isExcluded ? 'checked' : ''} />
        <span class="switch-slider"></span>
      </label>
    </div>

    ${cat.source === 'custom-domain' ? `
      <button type="button" class="btn btn-sm" id="drawer-reset-rule-btn">Reset to Automatic Category</button>
    ` : ''}
  `;

  const sparkColor = cat.polarity === POLARITY.PRODUCTIVE
    ? '#34D399'
    : cat.polarity === POLARITY.UNPRODUCTIVE
      ? '#FB7185'
      : '#38BDF8';
  renderSparkline(document.getElementById('drawer-sparkline'), hist14.daily, sparkColor);

  document.getElementById('drawer-exclude-toggle')?.addEventListener('change', async (evt) => {
    if (evt.target.checked) {
      state.settings = await storage.addExcludedDomain(domain);
      showToast(`Excluded ${domain} from tracking`);
    } else {
      state.settings = await storage.removeExcludedDomain(domain);
      showToast(`Resumed tracking ${domain}`);
    }
    await sendExtensionMessage({ type: RUNTIME_MESSAGES.UPDATE_SETTINGS, settings: { excludedDomains: state.settings.excludedDomains } });
  });

  document.getElementById('drawer-reset-rule-btn')?.addEventListener('click', async () => {
    state.customRules = await storage.removeDomainOverride(domain);
    showToast(`Reset ${domain} to automatic category`);
    renderDrawerContent(domain);
    renderCurrentView();
  });

  bindFaviconFallbacks(document.getElementById('site-drawer'));
}

// ============================================================================
// Global Helpers, Event Delegation, and Boot
// ============================================================================

function downloadTextFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderCurrentView() {
  const root = document.getElementById('view-root');
  if (!root) return;

  if (state.route === 'dashboard') {
    renderDashboardView(root);
  } else if (state.route === 'analytics') {
    renderAnalyticsView(root);
  } else if (state.route === 'reports') {
    renderReportsView(root);
  } else if (state.route === 'history') {
    renderHistoryView(root);
  } else if (state.route === 'categories') {
    renderCategoriesView(root);
  } else if (state.route === 'settings') {
    renderSettingsView(root);
  }
}

function closeMobileSidebar() {
  document.getElementById('sidebar')?.classList.remove('is-open');
  document.getElementById('sidebar-backdrop')?.classList.remove('is-open');
}

function bindGlobalEvents() {
  // Sidebar navigation
  document.getElementById('nav-list')?.addEventListener('click', (evt) => {
    const btn = evt.target.closest('[data-nav]');
    if (!btn) return;
    state.route = btn.dataset.nav;
    closeMobileSidebar();
    renderSidebarChrome();
    renderCurrentView();
  });

  // Mobile sidebar toggle
  document.getElementById('mobile-menu-btn')?.addEventListener('click', () => {
    const isOpen = document.getElementById('sidebar')?.classList.toggle('is-open');
    document.getElementById('sidebar-backdrop')?.classList.toggle('is-open', Boolean(isOpen));
  });

  document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);

  // Dismiss preview banner
  document.getElementById('dismiss-preview-btn')?.addEventListener('click', () => {
    state.previewBannerDismissed = true;
    renderSidebarChrome();
  });

  // Sidebar Pause / Resume
  document.getElementById('sidebar-pause-btn')?.addEventListener('click', async () => {
    const nextPaused = !state.settings?.paused;
    state.settings = await storage.saveSettings({ paused: nextPaused });
    await sendExtensionMessage({ type: RUNTIME_MESSAGES.SET_PAUSED, paused: nextPaused });
    updateLiveStatusPanel();
    showToast(nextPaused ? 'Tracking paused' : 'Tracking resumed');
  });

  // Delegated inline category selects & route jump & drawer triggers across all views and drawer
  document.addEventListener('change', async (evt) => {
    const sel = evt.target.closest('[data-action="reclassify-domain"]');
    if (!sel) return;
    const domain = sel.dataset.domain;
    const categoryId = sel.value;
    await handleDomainReclassify(domain, categoryId);
  });

  document.addEventListener('click', (evt) => {
    const jumpBtn = evt.target.closest('[data-jump-route]');
    if (jumpBtn) {
      state.route = jumpBtn.dataset.jumpRoute;
      renderSidebarChrome();
      renderCurrentView();
      return;
    }

    const drawerTrigger = evt.target.closest('[data-action="open-drawer"]');
    if (drawerTrigger && !evt.target.closest('select')) {
      openSiteDrawer(drawerTrigger.dataset.domain);
    }
  });

  // Drawer close controls
  document.getElementById('drawer-close-btn')?.addEventListener('click', closeSiteDrawer);
  document.getElementById('drawer-backdrop')?.addEventListener('click', closeSiteDrawer);

  // Confirm modal controls
  document.getElementById('confirm-cancel-btn')?.addEventListener('click', closeConfirmModal);
  document.getElementById('confirm-ok-btn')?.addEventListener('click', async () => {
    const fn = confirmHandler;
    closeConfirmModal();
    if (typeof fn === 'function') await fn();
  });

  // Keyboard shortcuts: Esc closes drawer/modal, '/' focuses search in Analytics
  document.addEventListener('keydown', (evt) => {
    if (evt.key === 'Escape') {
      closeSiteDrawer();
      closeConfirmModal();
      closeMobileSidebar();
    } else if (evt.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
      const searchEl = document.getElementById('analytics-search-input') || document.getElementById('builtin-search-input');
      if (searchEl) {
        evt.preventDefault();
        searchEl.focus();
      }
    }
  });

  // Live updates from background service worker storage writes
  storage.onStorageChanged(async () => {
    await loadAllState();
    updateLiveStatusPanel();
    // Re-render dashboard/popup-synced views smoothly unless user is typing inside an input
    const tag = document.activeElement?.tagName;
    if (tag !== 'INPUT' && tag !== 'SELECT' && state.route === 'dashboard') {
      renderCurrentView();
    }
  });
}

async function boot() {
  await storage.init();
  await loadAllState({ flushFirst: true });

  // Respect URL hash if opened directly to #analytics, #history, #settings, etc.
  const hash = window.location.hash.replace('#', '');
  if (NAV_ITEMS.some((n) => n.id === hash)) {
    state.route = hash;
  }

  renderSidebarChrome();
  renderCurrentView();
  bindGlobalEvents();

  if (liveTimerHandle) clearInterval(liveTimerHandle);
  liveTimerHandle = setInterval(updateLiveStatusPanel, 1000);
}

boot();
