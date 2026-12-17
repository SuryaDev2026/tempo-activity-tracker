/**
 * Pure analytics aggregation engine.
 * Computes daily/weekly/monthly/custom-period KPIs, site rankings, category breakdowns,
 * hourly curves, day-of-week patterns, insights, and RFC-4180 CSV exports.
 * Reclassifying any domain immediately recomputes every metric dynamically.
 */

import { categorizeDomain } from './categorizer.js';
import { POLARITY } from './constants.js';
import { formatDuration, formatHourRange, formatWeekdayLong, parseDateKey } from './time.js';

/**
 * Computes Focus Score percentage (0-100) from productiveMs & unproductiveMs.
 * Neutral time is excluded from the denominator so search/mail doesn't dilute focus score.
 * Returns null if productiveMs + unproductiveMs === 0.
 *
 * @param {number} productiveMs
 * @param {number} unproductiveMs
 * @returns {number | null}
 */
export function computeFocusScore(productiveMs, unproductiveMs) {
  const denom = productiveMs + unproductiveMs;
  if (denom <= 0) return null;
  return Math.round((productiveMs / denom) * 100);
}

/**
 * Aggregates browsing logs across an ordered list of dateKeys.
 *
 * @param {Record<string, { date: string, domains: Record<string, any> }>} daysMap
 * @param {string[]} dateKeys
 * @param {object} customRules
 * @param {Array} customCategories
 */
export function aggregatePeriod(daysMap, dateKeys, customRules = {}, customCategories = []) {
  const siteMap = new Map();
  const categoryMap = new Map();
  const dailySeries = [];
  const hourlySeries = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    productiveMs: 0,
    unproductiveMs: 0,
    neutralMs: 0,
    totalMs: 0
  }));

  let totalMs = 0;
  let productiveMs = 0;
  let unproductiveMs = 0;
  let neutralMs = 0;
  let totalVisits = 0;

  // Cache classification per domain for this aggregation pass
  const categoryCache = new Map();
  const getCat = (domain) => {
    if (!categoryCache.has(domain)) {
      categoryCache.set(domain, categorizeDomain(domain, customRules, customCategories));
    }
    return categoryCache.get(domain);
  };

  for (const dateKey of dateKeys) {
    const dayObj = daysMap[dateKey];
    let dayTotal = 0;
    let dayProd = 0;
    let dayUnprod = 0;
    let dayNeutral = 0;
    let dayVisits = 0;

    if (dayObj && dayObj.domains) {
      for (const [domain, stats] of Object.entries(dayObj.domains)) {
        const timeMs = Math.max(0, Number(stats.timeMs) || 0);
        const visits = Math.max(0, Number(stats.visits) || 0);
        if (timeMs === 0 && visits === 0) continue;

        const cat = getCat(domain);

        totalMs += timeMs;
        dayTotal += timeMs;
        totalVisits += visits;
        dayVisits += visits;

        if (cat.polarity === POLARITY.PRODUCTIVE) {
          productiveMs += timeMs;
          dayProd += timeMs;
        } else if (cat.polarity === POLARITY.UNPRODUCTIVE) {
          unproductiveMs += timeMs;
          dayUnprod += timeMs;
        } else {
          neutralMs += timeMs;
          dayNeutral += timeMs;
        }

        // Accumulate hourly buckets
        if (stats.hourlyMs && typeof stats.hourlyMs === 'object') {
          for (const [hrKey, hrVal] of Object.entries(stats.hourlyMs)) {
            const hr = Number(hrKey);
            const val = Math.max(0, Number(hrVal) || 0);
            if (Number.isInteger(hr) && hr >= 0 && hr <= 23 && val > 0) {
              hourlySeries[hr].totalMs += val;
              if (cat.polarity === POLARITY.PRODUCTIVE) {
                hourlySeries[hr].productiveMs += val;
              } else if (cat.polarity === POLARITY.UNPRODUCTIVE) {
                hourlySeries[hr].unproductiveMs += val;
              } else {
                hourlySeries[hr].neutralMs += val;
              }
            }
          }
        }

        // Accumulate site entry
        let siteEntry = siteMap.get(domain);
        if (!siteEntry) {
          siteEntry = {
            domain,
            timeMs: 0,
            visits: 0,
            lastVisited: 0,
            lastTitle: '',
            category: cat
          };
          siteMap.set(domain, siteEntry);
        }
        siteEntry.timeMs += timeMs;
        siteEntry.visits += visits;
        if ((Number(stats.lastVisited) || 0) >= siteEntry.lastVisited) {
          siteEntry.lastVisited = Number(stats.lastVisited) || 0;
          if (stats.lastTitle) {
            siteEntry.lastTitle = stats.lastTitle;
          }
        }

        // Accumulate sub-category breakdown
        let catEntry = categoryMap.get(cat.categoryId);
        if (!catEntry) {
          catEntry = {
            categoryId: cat.categoryId,
            categoryName: cat.categoryName,
            polarity: cat.polarity,
            color: cat.color,
            timeMs: 0,
            visits: 0,
            domainsCount: 0
          };
          categoryMap.set(cat.categoryId, catEntry);
        }
        catEntry.timeMs += timeMs;
        catEntry.visits += visits;
      }
    }

    dailySeries.push({
      dateKey,
      productiveMs: dayProd,
      unproductiveMs: dayUnprod,
      neutralMs: dayNeutral,
      totalMs: dayTotal,
      visits: dayVisits,
      focusScore: computeFocusScore(dayProd, dayUnprod)
    });
  }

  // Finalize sites array
  const sites = [...siteMap.values()].map((s) => ({
    ...s,
    avgSessionMs: s.visits > 0 ? Math.round(s.timeMs / s.visits) : s.timeMs,
    sharePct: totalMs > 0 ? (s.timeMs / totalMs) * 100 : 0
  }));

  sites.sort((a, b) => b.timeMs - a.timeMs || b.visits - a.visits || a.domain.localeCompare(b.domain));

  // Count unique domains per category
  for (const s of sites) {
    const catEntry = categoryMap.get(s.category.categoryId);
    if (catEntry) catEntry.domainsCount += 1;
  }

  const byCategory = [...categoryMap.values()]
    .map((c) => ({
      ...c,
      sharePct: totalMs > 0 ? (c.timeMs / totalMs) * 100 : 0
    }))
    .sort((a, b) => b.timeMs - a.timeMs);

  return {
    totalMs,
    productiveMs,
    unproductiveMs,
    neutralMs,
    totalVisits,
    uniqueDomains: sites.length,
    focusScore: computeFocusScore(productiveMs, unproductiveMs),
    productiveSharePct: totalMs > 0 ? (productiveMs / totalMs) * 100 : 0,
    unproductiveSharePct: totalMs > 0 ? (unproductiveMs / totalMs) * 100 : 0,
    neutralSharePct: totalMs > 0 ? (neutralMs / totalMs) * 100 : 0,
    avgSessionMs: totalVisits > 0 ? Math.round(totalMs / totalVisits) : 0,
    sites,
    byCategory,
    dailySeries,
    hourlySeries
  };
}

/**
 * Computes comparison deltas between current day and comparison (previous) day.
 *
 * @param {ReturnType<typeof aggregatePeriod>} currentAgg
 * @param {ReturnType<typeof aggregatePeriod>} prevAgg
 */
export function computeDayComparison(currentAgg, prevAgg) {
  const pctChange = (cur, prev) => {
    if (!prev || prev <= 0) return null;
    return Math.round(((cur - prev) / prev) * 100);
  };

  return {
    totalDeltaMs: currentAgg.totalMs - prevAgg.totalMs,
    totalDeltaPct: pctChange(currentAgg.totalMs, prevAgg.totalMs),
    productiveDeltaMs: currentAgg.productiveMs - prevAgg.productiveMs,
    productiveDeltaPct: pctChange(currentAgg.productiveMs, prevAgg.productiveMs),
    unproductiveDeltaMs: currentAgg.unproductiveMs - prevAgg.unproductiveMs,
    unproductiveDeltaPct: pctChange(currentAgg.unproductiveMs, prevAgg.unproductiveMs),
    visitsDelta: currentAgg.totalVisits - prevAgg.totalVisits,
    visitsDeltaPct: pctChange(currentAgg.totalVisits, prevAgg.totalVisits),
    focusDeltaPts:
      currentAgg.focusScore !== null && prevAgg.focusScore !== null
        ? currentAgg.focusScore - prevAgg.focusScore
        : null
  };
}

/**
 * Computes Mon-Sun Day-of-Week average browsing habits from a dailySeries array.
 *
 * @param {Array<{ dateKey: string, productiveMs: number, unproductiveMs: number, neutralMs: number, totalMs: number }>} dailySeries
 */
export function computeDayOfWeekStats(dailySeries) {
  // Ordered Monday (0) .. Sunday (6)
  const buckets = [1, 2, 3, 4, 5, 6, 0].map((jsDay) => ({
    jsDay,
    label: formatWeekdayLong(jsDay),
    shortLabel: formatWeekdayLong(jsDay).slice(0, 3),
    productiveSum: 0,
    unproductiveSum: 0,
    neutralSum: 0,
    totalSum: 0,
    activeDays: 0
  }));

  const byJsDay = new Map(buckets.map((b) => [b.jsDay, b]));

  for (const row of dailySeries) {
    if (!row || row.totalMs <= 0) continue;
    const d = parseDateKey(row.dateKey);
    const bucket = byJsDay.get(d.getDay());
    if (!bucket) continue;
    bucket.productiveSum += row.productiveMs;
    bucket.unproductiveSum += row.unproductiveMs;
    bucket.neutralSum += row.neutralMs;
    bucket.totalSum += row.totalMs;
    bucket.activeDays += 1;
  }

  const stats = buckets.map((b) => {
    const div = Math.max(1, b.activeDays);
    const avgProductiveMs = b.activeDays > 0 ? Math.round(b.productiveSum / div) : 0;
    const avgUnproductiveMs = b.activeDays > 0 ? Math.round(b.unproductiveSum / div) : 0;
    const avgNeutralMs = b.activeDays > 0 ? Math.round(b.neutralSum / div) : 0;
    const avgTotalMs = b.activeDays > 0 ? Math.round(b.totalSum / div) : 0;
    return {
      jsDay: b.jsDay,
      label: b.label,
      shortLabel: b.shortLabel,
      activeDays: b.activeDays,
      avgProductiveMs,
      avgUnproductiveMs,
      avgNeutralMs,
      avgTotalMs,
      focusScore: computeFocusScore(avgProductiveMs, avgUnproductiveMs)
    };
  });

  const activeOnly = stats.filter((s) => s.activeDays > 0);
  let mostFocusedDay = null;
  let mostDistractedDay = null;
  if (activeOnly.length > 0) {
    mostFocusedDay = [...activeOnly].sort((a, b) => b.avgProductiveMs - a.avgProductiveMs)[0];
    mostDistractedDay = [...activeOnly].sort((a, b) => b.avgUnproductiveMs - a.avgUnproductiveMs)[0];
  }

  return {
    days: stats,
    mostFocusedDay,
    mostDistractedDay
  };
}

/**
 * Extracts per-day history and peak hour for a single domain (used by the Site Detail Drawer).
 *
 * @param {string} domain
 * @param {Record<string, any>} daysMap
 * @param {string[]} dateKeys
 */
export function computeDomainHistory(domain, daysMap, dateKeys) {
  let totalMs = 0;
  let totalVisits = 0;
  let lastVisited = 0;
  let lastTitle = '';
  const hourlyTotals = new Array(24).fill(0);
  const daily = [];

  for (const dk of dateKeys) {
    const info = daysMap[dk]?.domains?.[domain];
    const timeMs = Math.max(0, Number(info?.timeMs) || 0);
    const visits = Math.max(0, Number(info?.visits) || 0);
    totalMs += timeMs;
    totalVisits += visits;

    if (info && (Number(info.lastVisited) || 0) >= lastVisited) {
      lastVisited = Number(info.lastVisited) || 0;
      if (info.lastTitle) lastTitle = info.lastTitle;
    }

    if (info?.hourlyMs) {
      for (const [h, ms] of Object.entries(info.hourlyMs)) {
        const idx = Number(h);
        if (Number.isInteger(idx) && idx >= 0 && idx <= 23) {
          hourlyTotals[idx] += Math.max(0, Number(ms) || 0);
        }
      }
    }

    daily.push({ dateKey: dk, timeMs, visits });
  }

  let peakHour = null;
  let peakHourMs = 0;
  for (let h = 0; h < 24; h += 1) {
    if (hourlyTotals[h] > peakHourMs) {
      peakHourMs = hourlyTotals[h];
      peakHour = h;
    }
  }

  return {
    domain,
    totalMs,
    totalVisits,
    avgSessionMs: totalVisits > 0 ? Math.round(totalMs / totalVisits) : 0,
    activeDays: daily.filter((d) => d.timeMs > 0).length,
    lastVisited,
    lastTitle,
    peakHour,
    peakHourLabel: peakHour !== null ? formatHourRange(peakHour) : '—',
    daily
  };
}

/**
 * Generates concise, data-driven insights for the Visual Reports page.
 */
export function computeInsights(periodAgg, dowStats) {
  const activeHours = periodAgg.hourlySeries.filter((h) => h.productiveMs > 0);
  const peakFocusHourObj = activeHours.length > 0
    ? [...activeHours].sort((a, b) => b.productiveMs - a.productiveMs)[0]
    : null;

  const activeDays = periodAgg.dailySeries.filter((d) => d.totalMs > 0);
  const avgDailyMs = activeDays.length > 0
    ? Math.round(periodAgg.totalMs / activeDays.length)
    : 0;

  const topProductiveSite = periodAgg.sites.find((s) => s.category.polarity === POLARITY.PRODUCTIVE) || null;
  const topDistractionSite = periodAgg.sites.find((s) => s.category.polarity === POLARITY.UNPRODUCTIVE) || null;

  return {
    peakFocusHour: peakFocusHourObj ? formatHourRange(peakFocusHourObj.hour) : '—',
    peakFocusHourDetail: peakFocusHourObj ? `${formatDuration(peakFocusHourObj.productiveMs)} productive` : 'No productive data',
    avgDailyFormatted: formatDuration(avgDailyMs),
    activeDaysCount: activeDays.length,
    mostFocusedDay: dowStats.mostFocusedDay ? dowStats.mostFocusedDay.label : '—',
    mostFocusedDayDetail: dowStats.mostFocusedDay ? `Avg ${formatDuration(dowStats.mostFocusedDay.avgProductiveMs)} productive` : 'No weekday data',
    topProductiveSite: topProductiveSite ? topProductiveSite.domain : '—',
    topProductiveSiteDetail: topProductiveSite ? formatDuration(topProductiveSite.timeMs) : 'None recorded',
    topDistractionSite: topDistractionSite ? topDistractionSite.domain : '—',
    topDistractionSiteDetail: topDistractionSite ? formatDuration(topDistractionSite.timeMs) : 'None recorded'
  };
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Serializes ranked site analytics into RFC-4180 CSV format.
 *
 * @param {Array} sites
 * @returns {string}
 */
export function serializeSitesToCsv(sites) {
  const headers = [
    'Rank',
    'Domain',
    'Polarity',
    'Category',
    'Time (Minutes)',
    'Formatted Time',
    'Visits',
    'Avg Session (Seconds)',
    'Share %',
    'Last Visited'
  ];

  const rows = [headers.map(escapeCsvCell).join(',')];
  sites.forEach((site, idx) => {
    const mins = (site.timeMs / 60000).toFixed(2);
    const avgSec = Math.round(site.avgSessionMs / 1000);
    const share = site.sharePct.toFixed(1);
    const lastIso = site.lastVisited ? new Date(site.lastVisited).toISOString() : '';

    const cells = [
      idx + 1,
      site.domain,
      site.category.polarity,
      site.category.categoryName,
      mins,
      formatDuration(site.timeMs, 'detailed'),
      site.visits,
      avgSec,
      share,
      lastIso
    ];
    rows.push(cells.map(escapeCsvCell).join(','));
  });

  return rows.join('\n');
}
