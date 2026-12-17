/**
 * Domain parsing, wildcard pattern matching, exclusion checks, monogram badges, and HTML escaping.
 */

const TWO_PART_TLDS = new Set([
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk',
  'co.in', 'ac.in', 'org.in', 'edu.in', 'gov.in',
  'com.au', 'edu.au', 'org.au', 'gov.au',
  'co.jp', 'ne.jp', 'or.jp', 'ac.jp',
  'com.br', 'com.mx', 'co.nz', 'co.za', 'com.sg', 'com.cn'
]);

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

/**
 * Extracts a normalized domain from a URL string.
 * Returns null for non-http(s) URLs (chrome://, chrome-extension://, file://, about:, etc.)
 * or invalid URLs. Strips a leading "www." while preserving meaningful subdomains.
 *
 * @param {string | null | undefined} urlString
 * @returns {string | null}
 */
export function extractDomain(urlString) {
  if (!urlString || typeof urlString !== 'string') return null;
  const trimmed = urlString.trim();
  if (!trimmed) return null;

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    return null;
  }

  let host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host) return null;

  if (host.startsWith('www.')) {
    host = host.slice(4);
  }

  return host || null;
}

/**
 * Normalizes a domain or pattern string entered manually by a user.
 * Accepts full URLs or bare hostnames / wildcard patterns.
 *
 * @param {string} input
 * @returns {string}
 */
export function normalizeDomainInput(input) {
  if (!input || typeof input !== 'string') return '';
  let value = input.trim().toLowerCase();
  if (!value) return '';

  if (value.startsWith('http://') || value.startsWith('https://')) {
    const extracted = extractDomain(value);
    if (extracted) return extracted;
  }

  value = value.replace(/^https?:\/\//, '');
  const slashIdx = value.indexOf('/');
  if (slashIdx !== -1) {
    value = value.slice(0, slashIdx);
  }
  const queryIdx = value.indexOf('?');
  if (queryIdx !== -1) {
    value = value.slice(0, queryIdx);
  }
  const portIdx = value.indexOf(':');
  if (portIdx !== -1 && !value.includes('[')) {
    value = value.slice(0, portIdx);
  }
  if (value.startsWith('www.')) {
    value = value.slice(4);
  }
  return value.replace(/\.$/, '');
}

/**
 * Returns the registrable parent domain for subdomain fallback (e.g., "en.wikipedia.org" -> "wikipedia.org").
 * Returns null if the domain is already at apex/registrable level or is an IP/localhost.
 *
 * @param {string} domain
 * @returns {string | null}
 */
export function getParentDomain(domain) {
  if (!domain || typeof domain !== 'string') return null;
  const clean = domain.toLowerCase().trim();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean) || clean === 'localhost') {
    return null;
  }

  const parts = clean.split('.').filter(Boolean);
  if (parts.length <= 2) return null;

  const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  if (TWO_PART_TLDS.has(lastTwo)) {
    if (parts.length <= 3) return null;
    return parts.slice(-3).join('.');
  }

  return parts.slice(-2).join('.');
}

/**
 * Matches a domain against a user pattern safely (no regex injection).
 * Supported patterns:
 * - Exact domain: "example.com" (also matches subdomains if exactDomainMatchesSubdomain is true)
 * - Leading wildcard: "*.edu" or "*.reddit.com" (matches any subdomain ending with suffix, plus apex for *.domain.tld)
 * - Trailing wildcard: "docs.*" or "dev.*"
 * - General wildcard with '*': converts '*' to '.*' safely with all other regex meta chars escaped
 *
 * @param {string} domain
 * @param {string} rawPattern
 * @returns {boolean}
 */
export function matchesPattern(domain, rawPattern) {
  if (!domain || !rawPattern || typeof domain !== 'string' || typeof rawPattern !== 'string') {
    return false;
  }

  const target = domain.toLowerCase().trim();
  let pattern = rawPattern.toLowerCase().trim();
  if (!pattern) return false;
  if (pattern.startsWith('www.')) {
    pattern = pattern.slice(4);
  }

  if (pattern === target) return true;

  // *.foo.com should match sub.foo.com AND foo.com; *.edu matches mit.edu & cs.stanford.edu
  if (pattern.startsWith('*.')) {
    const suffix = pattern.slice(2);
    if (!suffix) return false;
    return target === suffix || target.endsWith('.' + suffix);
  }

  if (!pattern.includes('*')) {
    return target === pattern;
  }

  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  const regex = new RegExp(`^${escaped}$`);
  return regex.test(target);
}

/**
 * Checks whether a domain matches any entry in the user's excluded domains list.
 *
 * @param {string | null} domain
 * @param {string[]} excludedList
 * @returns {boolean}
 */
export function isDomainExcluded(domain, excludedList) {
  if (!domain || !Array.isArray(excludedList) || excludedList.length === 0) {
    return false;
  }
  const clean = domain.toLowerCase();
  for (const item of excludedList) {
    if (!item || typeof item !== 'string') continue;
    const rule = normalizeDomainInput(item);
    if (!rule) continue;
    if (rule.includes('*')) {
      if (matchesPattern(clean, rule)) return true;
    } else if (clean === rule || clean.endsWith('.' + rule)) {
      return true;
    }
  }
  return false;
}

/**
 * Returns 1-2 uppercase characters for a clean monogram avatar badge.
 *
 * @param {string} domain
 * @returns {string}
 */
export function getDomainMonogram(domain) {
  if (!domain || typeof domain !== 'string') return '?';
  const clean = domain.replace(/^www\./, '').trim();
  if (!clean) return '?';
  const parts = clean.split('.');
  const primary = parts[0] || clean;
  if (primary.length >= 2) {
    return (primary[0] + primary[1]).toUpperCase();
  }
  return primary[0].toUpperCase();
}

/**
 * Deterministic dark-mode badge color for a domain.
 * Deliberately skips purple/violet hue range (255..305) to preserve visual palette harmony.
 *
 * @param {string} domain
 * @returns {{ bg: string, fg: string, border: string }}
 */
export function getDomainBadgeColor(domain) {
  let hash = 2166136261;
  const str = String(domain || 'site');
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Curated non-purple hues: Emerald, Teal, Sky, Blue, Amber, Orange, Coral, Mint
  const paletteHues = [152, 174, 198, 214, 38, 24, 350, 142];
  const hue = paletteHues[(hash >>> 0) % paletteHues.length];
  return {
    bg: `hsla(${hue}, 58%, 45%, 0.16)`,
    fg: `hsl(${hue}, 76%, 72%)`,
    border: `hsla(${hue}, 58%, 55%, 0.25)`
  };
}

/**
 * Safely escapes arbitrary strings before inserting into HTML templates.
 *
 * @param {unknown} str
 * @returns {string}
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
