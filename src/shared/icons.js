/**
 * Minimal crisp SVG icons (1.5px stroke) + local-only favicon/monogram renderer.
 * Uses chrome://_favicon/ inside extension context (never hits external servers)
 * and falls back cleanly to deterministic colored monogram avatars.
 */

import { escapeHtml, getDomainBadgeColor, getDomainMonogram } from './domain.js';
import { isExtensionContext } from './storage.js';

const ICON_PATHS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  analytics: '<path d="M3 3v18h18"/><path d="M7 15v2"/><path d="M11 11v6"/><path d="M15 7v10"/><path d="M19 10v7"/>',
  reports: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  history: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  categories: '<path d="M4 6h16"/><path d="M4 12h10"/><path d="M4 18h14"/><circle cx="19" cy="12" r="2"/>',
  settings: '<path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.79 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  play: '<polygon points="6 4 20 12 6 20 6 4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  chevronLeft: '<polyline points="15 18 9 12 15 6"/>',
  chevronRight: '<polyline points="9 18 15 12 9 6"/>',
  close: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  menu: '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>'
};

export function icon(name, size = 16, extraClass = '') {
  const path = ICON_PATHS[name] || '';
  return `<svg class="tempo-icon ${extraClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

/**
 * Builds local-first site avatar markup (Chrome internal _favicon cache when inside extension,
 * deterministic crisp monogram fallback when outside or if icon isn't cached).
 * Uses zero inline event attributes (CSP-safe!).
 *
 * @param {string} domain
 * @param {'sm' | 'md' | 'lg'} [size]
 * @returns {string}
 */
export function renderSiteAvatarHtml(domain, size = 'md') {
  const monogram = escapeHtml(getDomainMonogram(domain));
  const palette = getDomainBadgeColor(domain);
  const safeDomain = escapeHtml(domain);

  let imgTag = '';
  if (isExtensionContext()) {
    try {
      const favUrl = chrome.runtime.getURL('/_favicon/') +
        `?pageUrl=${encodeURIComponent(`https://${domain}`)}&size=32`;
      imgTag = `<img class="site-avatar-img" src="${escapeHtml(favUrl)}" alt="" loading="lazy" data-favicon-domain="${safeDomain}" />`;
    } catch {
      imgTag = '';
    }
  }

  return `<span class="site-avatar site-avatar--${size}" style="--badge-bg:${palette.bg};--badge-fg:${palette.fg};--badge-border:${palette.border};" data-domain="${safeDomain}">
    ${imgTag}
    <span class="site-avatar-mono${imgTag ? ' is-hidden' : ''}">${monogram}</span>
  </span>`;
}

/**
 * Attaches CSP-compliant error listeners on favicon <img> tags inside container so uncached
 * favicons cleanly reveal the monogram badge without broken image glyphs.
 *
 * @param {HTMLElement} container
 */
export function bindFaviconFallbacks(container) {
  if (!container) return;
  const imgs = container.querySelectorAll('img.site-avatar-img');
  imgs.forEach((img) => {
    if (img.dataset.bound === '1') return;
    img.dataset.bound = '1';
    img.addEventListener('error', () => {
      img.style.display = 'none';
      const mono = img.parentElement?.querySelector('.site-avatar-mono');
      if (mono) mono.classList.remove('is-hidden');
    });
  });
}
