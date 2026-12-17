/**
 * Tempo Chrome Toolbar Popup Controller
 * Flushes live active session on open, displays active tab + 1-click inline category switcher,
 * compact Focus Score ring, today's summary metrics, Top 5 sites, and Open Full Dashboard button.
 */

import { aggregatePeriod } from '../shared/analytics.js';
import { categorizeDomain, getAllCategories } from '../shared/categorizer.js';
import { POLARITY, RUNTIME_MESSAGES } from '../shared/constants.js';
import { escapeHtml } from '../shared/domain.js';
import { bindFaviconFallbacks, icon, renderSiteAvatarHtml } from '../shared/icons.js';
import { isExtensionContext, storage } from '../shared/storage.js';
import { formatDuration, toDateKey } from '../shared/time.js';

const popupState = {
  settings: null,
  customRules: { domains: {}, patterns: [] },
  customCategories: [],
  activeSession: null,
  todayAgg: null
};

let clockTimer = null;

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

function buildCategoryOptions(selectedId) {
  const all = Object.values(getAllCategories(popupState.customCategories));
  const groups = [
    { polarity: POLARITY.PRODUCTIVE, label: 'Productive' },
    { polarity: POLARITY.UNPRODUCTIVE, label: 'Unproductive' },
    { polarity: POLARITY.NEUTRAL, label: 'Neutral' }
  ];
  return groups.map((g) => {
    const items = all.filter((c) => c.polarity === g.polarity);
    if (!items.length) return '';
    return `<optgroup label="${g.label}">${items.map((c) => `<option value="${escapeHtml(c.id)}" ${c.id === selectedId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}</optgroup>`;
  }).join('');
}

async function refreshPopupData({ flushFirst = false } = {}) {
  if (flushFirst && isExtensionContext()) {
    const res = await sendExtensionMessage({ type: RUNTIME_MESSAGES.FLUSH_NOW });
    if (res && res.ok) {
      popupState.activeSession = res.activeSession || null;
    }
  }

  const todayKey = toDateKey();
  const [settings, customRules, customCategories, daysMap] = await Promise.all([
    storage.getSettings(),
    storage.getCustomRules(),
    storage.getCustomCategories(),
    storage.getDays([todayKey])
  ]);

  popupState.settings = settings;
  popupState.customRules = customRules;
  popupState.customCategories = customCategories;
  popupState.todayAgg = aggregatePeriod(daysMap, [todayKey], customRules, customCategories);
}

function updateHeaderStatus() {
  const dot = document.getElementById('popup-status-dot');
  const txt = document.getElementById('popup-status-text');
  const btn = document.getElementById('popup-pause-btn');
  if (!dot || !txt || !btn) return;

  const paused = Boolean(popupState.settings?.paused);
  dot.classList.remove('is-paused', 'is-preview');

  if (paused) {
    dot.classList.add('is-paused');
    txt.textContent = 'Paused';
    btn.textContent = 'Resume';
  } else if (!isExtensionContext()) {
    dot.classList.add('is-preview');
    txt.textContent = 'Preview';
    btn.textContent = 'Pause';
  } else {
    txt.textContent = 'Active';
    btn.textContent = 'Pause';
  }
}

function renderPopupRing(agg) {
  const total = agg.productiveMs + agg.unproductiveMs + agg.neutralMs;
  const size = 78;
  const cx = 39;
  const cy = 39;
  const r = 30;
  const circ = 2 * Math.PI * r;

  const segs = [
    { val: agg.productiveMs, color: '#34D399' },
    { val: agg.neutralMs, color: '#64748B' },
    { val: agg.unproductiveMs, color: '#FB7185' }
  ].filter((s) => s.val > 0);

  let offset = 0;
  const arcs = total > 0 ? segs.map((s) => {
    const len = (s.val / total) * circ;
    const draw = Math.max(2, len - (segs.length > 1 ? 2.5 : 0));
    const dashOffset = -offset;
    offset += len;
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${draw.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
  }).join('') : '';

  const scoreTxt = agg.focusScore !== null ? `${agg.focusScore}%` : '—';
  return `
    <div class="popup-ring-box">
      <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="8" />
        ${arcs}
      </svg>
      <div class="popup-ring-center">
        <span class="popup-ring-score">${scoreTxt}</span>
        <span class="popup-ring-label">Focus</span>
      </div>
    </div>
  `;
}

function renderPopup() {
  updateHeaderStatus();
  const main = document.getElementById('popup-main');
  const agg = popupState.todayAgg;
  if (!main || !agg) return;

  const activeDom = popupState.activeSession?.domain || (!isExtensionContext() ? agg.sites[0]?.domain : null);
  const activeCat = activeDom ? categorizeDomain(activeDom, popupState.customRules, popupState.customCategories) : null;
  const topSites = agg.sites.slice(0, 5);
  const maxSiteMs = Math.max(1, ...topSites.map((s) => s.timeMs));

  const activeCardHtml = activeDom ? `
    <section class="card popup-active-card">
      <div class="popup-active-top">
        <div class="popup-active-site">
          ${renderSiteAvatarHtml(activeDom, 'md')}
          <div style="min-width:0;">
            <div class="popup-active-domain">${escapeHtml(activeDom)}</div>
            <div class="popup-active-sub" id="popup-live-clock">
              ${popupState.activeSession ? `Session · ${formatDuration(Date.now() - popupState.activeSession.startedAt, 'clock')}` : 'Top site in preview'}
            </div>
          </div>
        </div>
        <span class="cat-select-wrap">
          <select id="popup-active-cat-select" class="cat-select cat-select--${escapeHtml(activeCat.polarity)}" data-domain="${escapeHtml(activeDom)}" aria-label="Category for ${escapeHtml(activeDom)}">
            ${buildCategoryOptions(activeCat.categoryId)}
          </select>
        </span>
      </div>
    </section>
  ` : `
    <section class="card popup-active-card">
      <div class="popup-active-domain">${popupState.settings?.paused ? 'Tracking is paused' : 'No active website tab'}</div>
      <div class="popup-active-sub">Open any website to track visits and active time automatically.</div>
    </section>
  `;

  const topHtml = topSites.length === 0 ? `
    <div class="empty-state" style="padding:18px 8px;">
      <div class="empty-state-title">No sites tracked today</div>
      <p class="empty-state-desc">Browse normally and check back anytime.</p>
    </div>
  ` : topSites.map((s) => {
    const pct = Math.max(5, Math.round((s.timeMs / maxSiteMs) * 100));
    return `
      <div class="popup-site-row">
        <div class="popup-site-top">
          <div class="popup-site-left">
            ${renderSiteAvatarHtml(s.domain, 'sm')}
            <span class="popup-site-domain">${escapeHtml(s.domain)}</span>
          </div>
          <span class="popup-site-time">${formatDuration(s.timeMs)} <span class="muted" style="font-weight:400;">· ${s.visits}v</span></span>
        </div>
        <div class="prop-bar-track">
          <div class="prop-bar-fill prop-bar-fill--${escapeHtml(s.category.polarity)}" style="width:${pct}%;"></div>
        </div>
      </div>
    `;
  }).join('');

  main.innerHTML = `
    ${activeCardHtml}

    <section class="card popup-summary-card">
      ${renderPopupRing(agg)}
      <div class="popup-metrics-grid">
        <div class="popup-metric-item">
          <span class="popup-metric-lbl">Total Today</span>
          <span class="popup-metric-val">${formatDuration(agg.totalMs)}</span>
        </div>
        <div class="popup-metric-item">
          <span class="popup-metric-lbl">Visits</span>
          <span class="popup-metric-val">${agg.totalVisits}</span>
        </div>
        <div class="popup-metric-item">
          <span class="popup-metric-lbl">Productive</span>
          <span class="popup-metric-val popup-metric-val--prod">${formatDuration(agg.productiveMs)}</span>
        </div>
        <div class="popup-metric-item">
          <span class="popup-metric-lbl">Distracting</span>
          <span class="popup-metric-val popup-metric-val--unprod">${formatDuration(agg.unproductiveMs)}</span>
        </div>
      </div>
    </section>

    <section class="card popup-top-card">
      <div class="popup-top-header">
        <span>Top Websites Today</span>
        <span class="mono muted">${agg.uniqueDomains} sites</span>
      </div>
      <div class="popup-site-list">${topHtml}</div>
    </section>
  `;

  document.getElementById('popup-active-cat-select')?.addEventListener('change', async (evt) => {
    const dom = evt.target.dataset.domain;
    const catId = evt.target.value;
    const allCats = getAllCategories(popupState.customCategories);
    const chosen = allCats[catId];
    if (!chosen) return;
    popupState.customRules = await storage.setDomainOverride(dom, chosen.polarity, chosen.id);
    await refreshPopupData();
    renderPopup();
  });

  bindFaviconFallbacks(main);
}

async function bootPopup() {
  const shieldEl = document.getElementById('popup-shield-icon');
  if (shieldEl) shieldEl.innerHTML = icon('shield', 12);

  await storage.init();
  await refreshPopupData({ flushFirst: true });
  renderPopup();

  document.getElementById('popup-pause-btn')?.addEventListener('click', async () => {
    const nextPaused = !popupState.settings?.paused;
    popupState.settings = await storage.saveSettings({ paused: nextPaused });
    await sendExtensionMessage({ type: RUNTIME_MESSAGES.SET_PAUSED, paused: nextPaused });
    await refreshPopupData();
    renderPopup();
  });

  document.getElementById('popup-open-dashboard-btn')?.addEventListener('click', () => {
    if (isExtensionContext()) {
      chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
      window.close();
    } else {
      window.open('dashboard.html', '_blank');
    }
  });

  if (clockTimer) clearInterval(clockTimer);
  clockTimer = setInterval(() => {
    const clockEl = document.getElementById('popup-live-clock');
    if (clockEl && popupState.activeSession && !popupState.settings?.paused) {
      const elapsed = Math.max(0, Date.now() - popupState.activeSession.startedAt);
      clockEl.textContent = `Session · ${formatDuration(elapsed, 'clock')}`;
    }
  }, 1000);
}

bootPopup();
