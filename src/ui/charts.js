/**
 * Interactive SVG Charting Components for Tempo.
 * Zero dependencies — crisp vector rendering, dynamic viewport-clamped HTML tooltips,
 * hover highlights, and click drill-down callbacks.
 */

import { escapeHtml } from '../shared/domain.js';
import { formatDuration, formatHourLabel, formatHourRange, formatShortDay, formatWeekdayShort } from '../shared/time.js';

const COLORS = {
  productive: '#34D399',
  unproductive: '#FB7185',
  neutral: '#64748B',
  trend: '#38BDF8',
  grid: 'rgba(255, 255, 255, 0.06)',
  axis: '#667085',
  track: 'rgba(255, 255, 255, 0.07)'
};

function ensureTooltip(container) {
  let tip = container.querySelector('.chart-tooltip');
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'chart-tooltip';
    container.appendChild(tip);
  }
  return tip;
}

function positionTooltip(container, tip, pointerX, pointerY) {
  const rect = container.getBoundingClientRect();
  const tipWidth = tip.offsetWidth || 184;
  const tipHeight = tip.offsetHeight || 110;

  let left = pointerX + 14;
  if (left + tipWidth > rect.width - 6) {
    left = pointerX - tipWidth - 14;
  }
  left = Math.max(6, Math.min(rect.width - tipWidth - 6, left));

  let top = pointerY - tipHeight - 10;
  if (top < 4) {
    top = pointerY + 14;
  }
  top = Math.max(4, Math.min(Math.max(4, rect.height - tipHeight - 4), top));

  tip.style.left = `${Math.round(left)}px`;
  tip.style.top = `${Math.round(top)}px`;
}

/**
 * Renders an interactive Focus Donut Chart + Breakdown Legend.
 */
export function renderDonutChart(container, { productiveMs = 0, unproductiveMs = 0, neutralMs = 0, focusScore = null }) {
  if (!container) return;
  const total = productiveMs + unproductiveMs + neutralMs;

  if (total <= 0) {
    container.innerHTML = `
      <div class="empty-state" style="padding: 26px 12px;">
        <div class="empty-state-title">No activity recorded yet</div>
        <p class="empty-state-desc">Browse any website to see your productive vs. distracting ratio here.</p>
      </div>`;
    return;
  }

  const segments = [
    { key: 'productive', label: 'Productive', value: productiveMs, color: COLORS.productive, dotClass: 'productive' },
    { key: 'neutral', label: 'Neutral', value: neutralMs, color: COLORS.neutral, dotClass: 'neutral' },
    { key: 'unproductive', label: 'Unproductive', value: unproductiveMs, color: COLORS.unproductive, dotClass: 'unproductive' }
  ].filter((s) => s.value > 0);

  const size = 196;
  const cx = size / 2;
  const cy = size / 2;
  const r = 74;
  const circumference = 2 * Math.PI * r;
  const gapPx = segments.length > 1 ? 3 : 0;

  let offset = 0;
  const arcsHtml = segments.map((seg) => {
    const segLen = (seg.value / total) * circumference;
    const drawLen = Math.max(2, segLen - gapPx);
    const dashOffset = -offset;
    offset += segLen;
    return `<circle
      class="donut-arc"
      data-seg-key="${seg.key}"
      cx="${cx}" cy="${cy}" r="${r}"
      fill="none"
      stroke="${seg.color}"
      stroke-width="18"
      stroke-linecap="round"
      stroke-dasharray="${drawLen.toFixed(2)} ${circumference.toFixed(2)}"
      stroke-dashoffset="${dashOffset.toFixed(2)}"
      transform="rotate(-90 ${cx} ${cy})"
      style="transition: stroke-width 140ms ease, opacity 140ms ease; cursor: pointer;"
    />`;
  }).join('');

  const scoreText = focusScore !== null ? `${focusScore}%` : '—';
  const defaultCaption = focusScore !== null ? 'Focus Score' : 'Neutral Only';

  const legendRows = [
    { key: 'productive', label: 'Productive', value: productiveMs, dot: 'productive' },
    { key: 'unproductive', label: 'Unproductive', value: unproductiveMs, dot: 'unproductive' },
    { key: 'neutral', label: 'Neutral', value: neutralMs, dot: 'neutral' }
  ].map((row) => {
    const pct = total > 0 ? Math.round((row.value / total) * 100) : 0;
    return `<div class="donut-legend-row" data-legend-key="${row.key}">
      <span class="legend-item">
        <span class="polarity-dot polarity-dot--${row.dot}"></span>
        <span>${row.label}</span>
      </span>
      <span class="mono" style="font-size:12px;">${formatDuration(row.value)} <span class="muted">(${pct}%)</span></span>
    </div>`;
  }).join('');

  container.innerHTML = `
    <div class="donut-wrap">
      <div class="donut-svg-box">
        <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-label="Productivity distribution donut chart">
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${COLORS.track}" stroke-width="18" />
          ${arcsHtml}
        </svg>
        <div class="donut-center">
          <div class="donut-score" data-donut-main>${scoreText}</div>
          <div class="donut-caption" data-donut-caption>${defaultCaption}</div>
        </div>
      </div>
      <div class="donut-legend-list">${legendRows}</div>
    </div>
  `;

  const mainEl = container.querySelector('[data-donut-main]');
  const captionEl = container.querySelector('[data-donut-caption]');
  const arcs = container.querySelectorAll('.donut-arc');
  const legendItems = container.querySelectorAll('.donut-legend-row');

  const highlightSegment = (key) => {
    const seg = segments.find((s) => s.key === key);
    if (!seg) return;
    const pct = Math.round((seg.value / total) * 100);
    mainEl.textContent = `${pct}%`;
    captionEl.textContent = `${seg.label} · ${formatDuration(seg.value)}`;
    arcs.forEach((a) => {
      const match = a.dataset.segKey === key;
      a.setAttribute('stroke-width', match ? '22' : '16');
      a.style.opacity = match ? '1' : '0.45';
    });
  };

  const resetHighlight = () => {
    mainEl.textContent = scoreText;
    captionEl.textContent = defaultCaption;
    arcs.forEach((a) => {
      a.setAttribute('stroke-width', '18');
      a.style.opacity = '1';
    });
  };

  arcs.forEach((arc) => {
    arc.addEventListener('mouseenter', () => highlightSegment(arc.dataset.segKey));
    arc.addEventListener('mouseleave', resetHighlight);
  });

  legendItems.forEach((row) => {
    row.addEventListener('mouseenter', () => highlightSegment(row.dataset.legendKey));
    row.addEventListener('mouseleave', resetHighlight);
  });
}

/**
 * Renders an interactive stacked bar chart for either:
 * - mode: 'hourly' (24 hourly buckets 0..23)
 * - mode: 'daily' (N daily buckets from dailySeries)
 */
export function renderStackedBarChart(container, { items = [], mode = 'hourly', onBarClick = null, showTrendLine = false, height = 240 }) {
  if (!container) return;

  const hasAnyData = items.some((it) => (it.totalMs || 0) > 0);
  if (!hasAnyData) {
    container.innerHTML = `
      <div class="empty-state" style="min-height:${height}px;">
        <div class="empty-state-title">No browsing timeline yet</div>
        <p class="empty-state-desc">Activity will appear cleanly along this timeline once websites are visited.</p>
      </div>`;
    return;
  }

  const width = 760;
  const padLeft = 44;
  const padRight = showTrendLine ? 36 : 14;
  const padTop = 14;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxMs = Math.max(
    15 * 60_000, // at least 15m scale
    ...items.map((it) => it.totalMs || 0)
  );
  // Round maxMs up cleanly to nearest 15m or 30m or 1h step
  const stepMs = maxMs <= 60 * 60_000 ? 15 * 60_000 : maxMs <= 4 * 3600_000 ? 60 * 60_000 : 2 * 3600_000;
  const niceMaxMs = Math.ceil(maxMs / stepMs) * stepMs;

  const gridLevels = [0, 0.25, 0.5, 0.75, 1];
  const gridSvg = gridLevels.map((frac) => {
    const y = padTop + plotH * (1 - frac);
    const labelMs = Math.round(niceMaxMs * frac);
    return `
      <line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}" stroke="${COLORS.grid}" stroke-dasharray="${frac === 0 ? 'none' : '3 3'}" />
      <text x="${padLeft - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${COLORS.axis}" font-size="11" font-family="var(--font-mono)">${formatDuration(labelMs, 'axis')}</text>
    `;
  }).join('');

  const n = items.length;
  const slotW = plotW / Math.max(1, n);
  const barW = Math.max(5, Math.min(28, slotW * 0.62));

  const trendPoints = [];
  const barsSvg = items.map((item, idx) => {
    const x = padLeft + idx * slotW + (slotW - barW) / 2;
    const totalH = (item.totalMs / niceMaxMs) * plotH;
    const prodH = (item.productiveMs / niceMaxMs) * plotH;
    const neutH = (item.neutralMs / niceMaxMs) * plotH;
    const unprodH = (item.unproductiveMs / niceMaxMs) * plotH;

    let curY = padTop + plotH;
    let segments = '';

    if (prodH > 0) {
      const h = Math.max(2, prodH);
      curY -= h;
      segments += `<rect x="${x.toFixed(1)}" y="${curY.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${COLORS.productive}" />`;
    }
    if (neutH > 0) {
      const h = Math.max(2, neutH);
      curY -= h;
      segments += `<rect x="${x.toFixed(1)}" y="${curY.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${COLORS.neutral}" />`;
    }
    if (unprodH > 0) {
      const h = Math.max(2, unprodH);
      curY -= h;
      segments += `<rect x="${x.toFixed(1)}" y="${curY.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${COLORS.unproductive}" />`;
    }

    if (showTrendLine && item.focusScore !== null && item.focusScore !== undefined) {
      const tx = padLeft + idx * slotW + slotW / 2;
      const ty = padTop + plotH * (1 - item.focusScore / 100);
      trendPoints.push({ x: tx, y: ty, score: item.focusScore });
    }

    // X-axis labels
    let showLabel = false;
    let xLabel = '';
    if (mode === 'hourly') {
      showLabel = idx % 3 === 0 || idx === 23;
      xLabel = formatHourLabel(item.hour);
    } else if (n <= 7) {
      showLabel = true;
      xLabel = `${formatWeekdayShort(item.dateKey)} ${item.dateKey.slice(8)}`;
    } else if (n <= 15) {
      showLabel = idx % 2 === 0 || idx === n - 1;
      xLabel = formatShortDay(item.dateKey);
    } else {
      showLabel = idx % 5 === 0 || idx === n - 1;
      xLabel = formatShortDay(item.dateKey);
    }

    const labelSvg = showLabel
      ? `<text x="${(padLeft + idx * slotW + slotW / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" fill="${COLORS.axis}" font-size="11" font-family="var(--font-mono)">${escapeHtml(xLabel)}</text>`
      : '';

    const hitCursor = onBarClick && item.dateKey ? 'cursor: pointer;' : 'cursor: default;';
    return `
      <g class="bar-group" data-bar-idx="${idx}" style="${hitCursor}">
        <rect class="bar-hover-bg" x="${(padLeft + idx * slotW).toFixed(1)}" y="${padTop}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" rx="4" />
        ${segments}
        ${totalH === 0 ? `<line x1="${x.toFixed(1)}" y1="${padTop + plotH}" x2="${(x + barW).toFixed(1)}" y2="${padTop + plotH}" stroke="rgba(255,255,255,0.12)" stroke-width="1" />` : ''}
        ${labelSvg}
      </g>
    `;
  }).join('');

  let trendSvg = '';
  if (showTrendLine && trendPoints.length >= 2) {
    const pathD = trendPoints
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');
    const dots = trendPoints
      .map((pt) => `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="3" fill="${COLORS.trend}" stroke="#0B0D11" stroke-width="1.5" />`)
      .join('');
    const rightLabels = [0, 50, 100].map((pct) => {
      const y = padTop + plotH * (1 - pct / 100);
      return `<text x="${width - padRight + 6}" y="${(y + 4).toFixed(1)}" fill="${COLORS.trend}" font-size="10.5" font-family="var(--font-mono)">${pct}%</text>`;
    }).join('');
    trendSvg = `<path d="${pathD}" fill="none" stroke="${COLORS.trend}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;" />${dots}${rightLabels}`;
  }

  container.innerHTML = `
    <div class="chart-box" style="min-height:${height}px;">
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Activity timeline chart">
        ${gridSvg}
        ${barsSvg}
        ${trendSvg}
      </svg>
    </div>
  `;

  const box = container.querySelector('.chart-box');
  const tip = ensureTooltip(box);

  box.querySelectorAll('.bar-group').forEach((grp) => {
    const idx = Number(grp.dataset.barIdx);
    const item = items[idx];
    const bg = grp.querySelector('.bar-hover-bg');

    grp.addEventListener('mouseenter', (evt) => {
      if (bg) bg.setAttribute('fill', 'rgba(255, 255, 255, 0.04)');
      const title = mode === 'hourly'
        ? formatHourRange(item.hour)
        : `${formatWeekdayShort(item.dateKey)}, ${formatShortDay(item.dateKey)}`;

      tip.innerHTML = `
        <div class="chart-tooltip-title">${escapeHtml(title)}</div>
        <div class="chart-tooltip-row">
          <span class="chart-tooltip-label">Total</span>
          <span class="chart-tooltip-val">${formatDuration(item.totalMs, 'detailed')}</span>
        </div>
        <div class="chart-tooltip-row">
          <span class="chart-tooltip-label"><span class="polarity-dot polarity-dot--productive"></span>Productive</span>
          <span class="chart-tooltip-val">${formatDuration(item.productiveMs)}</span>
        </div>
        <div class="chart-tooltip-row">
          <span class="chart-tooltip-label"><span class="polarity-dot polarity-dot--unproductive"></span>Unproductive</span>
          <span class="chart-tooltip-val">${formatDuration(item.unproductiveMs)}</span>
        </div>
        <div class="chart-tooltip-row">
          <span class="chart-tooltip-label"><span class="polarity-dot polarity-dot--neutral"></span>Neutral</span>
          <span class="chart-tooltip-val">${formatDuration(item.neutralMs)}</span>
        </div>
        ${item.focusScore !== null && item.focusScore !== undefined ? `
        <div class="chart-tooltip-row" style="margin-top:5px;padding-top:4px;border-top:1px solid var(--border-subtle);">
          <span class="chart-tooltip-label">Focus Score</span>
          <span class="chart-tooltip-val" style="color:var(--accent-sky);">${item.focusScore}%</span>
        </div>` : ''}
      `;
      tip.classList.add('is-visible');
      const boxRect = box.getBoundingClientRect();
      positionTooltip(box, tip, evt.clientX - boxRect.left, evt.clientY - boxRect.top);
    });

    grp.addEventListener('mousemove', (evt) => {
      const boxRect = box.getBoundingClientRect();
      positionTooltip(box, tip, evt.clientX - boxRect.left, evt.clientY - boxRect.top);
    });

    grp.addEventListener('mouseleave', () => {
      if (bg) bg.setAttribute('fill', 'transparent');
      tip.classList.remove('is-visible');
    });

    if (onBarClick && item.dateKey) {
      grp.addEventListener('click', () => onBarClick(item.dateKey));
    }
  });
}

/**
 * Renders Mon-Sun grouped/stacked comparison bars showing average productive vs unproductive minutes.
 */
export function renderDayOfWeekChart(container, dowStats) {
  if (!container) return;
  const days = dowStats?.days || [];
  const hasAny = days.some((d) => d.avgTotalMs > 0);

  if (!hasAny) {
    container.innerHTML = `<div class="empty-state"><div class="empty-state-title">Not enough data yet</div></div>`;
    return;
  }

  const width = 520;
  const height = 220;
  const padLeft = 42;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxMs = Math.max(30 * 60_000, ...days.map((d) => Math.max(d.avgProductiveMs, d.avgUnproductiveMs)));
  const niceMaxMs = Math.ceil(maxMs / (30 * 60_000)) * (30 * 60_000);

  const gridSvg = [0, 0.5, 1].map((frac) => {
    const y = padTop + plotH * (1 - frac);
    const val = Math.round(niceMaxMs * frac);
    return `
      <line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}" stroke="${COLORS.grid}" stroke-dasharray="${frac === 0 ? 'none' : '3 3'}" />
      <text x="${padLeft - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${COLORS.axis}" font-size="11" font-family="var(--font-mono)">${formatDuration(val, 'axis')}</text>
    `;
  }).join('');

  const slotW = plotW / 7;
  const barW = 15;
  const gap = 4;

  const barsSvg = days.map((d, i) => {
    const cx = padLeft + i * slotW + slotW / 2;
    const prodH = (d.avgProductiveMs / niceMaxMs) * plotH;
    const unprodH = (d.avgUnproductiveMs / niceMaxMs) * plotH;

    const x1 = cx - barW - gap / 2;
    const x2 = cx + gap / 2;
    const y1 = padTop + plotH - prodH;
    const y2 = padTop + plotH - unprodH;

    return `
      <g class="dow-group" data-dow-idx="${i}">
        <rect class="dow-hover-bg" x="${(padLeft + i * slotW).toFixed(1)}" y="${padTop}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" rx="4" />
        ${prodH > 0 ? `<rect x="${x1.toFixed(1)}" y="${y1.toFixed(1)}" width="${barW}" height="${Math.max(2, prodH).toFixed(1)}" rx="3" fill="${COLORS.productive}" />` : ''}
        ${unprodH > 0 ? `<rect x="${x2.toFixed(1)}" y="${y2.toFixed(1)}" width="${barW}" height="${Math.max(2, unprodH).toFixed(1)}" rx="3" fill="${COLORS.unproductive}" />` : ''}
        <text x="${cx.toFixed(1)}" y="${height - 8}" text-anchor="middle" fill="${COLORS.axis}" font-size="11.5" font-family="var(--font-mono)">${d.shortLabel}</text>
      </g>
    `;
  }).join('');

  container.innerHTML = `
    <div class="chart-box" style="min-height:${height}px;">
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Average weekday habits chart">
        ${gridSvg}
        ${barsSvg}
      </svg>
    </div>
  `;

  const box = container.querySelector('.chart-box');
  const tip = ensureTooltip(box);

  box.querySelectorAll('.dow-group').forEach((grp) => {
    const idx = Number(grp.dataset.dowIdx);
    const d = days[idx];
    const bg = grp.querySelector('.dow-hover-bg');

    grp.addEventListener('mouseenter', () => {
      if (bg) bg.setAttribute('fill', 'rgba(255, 255, 255, 0.04)');
      tip.innerHTML = `
        <div class="chart-tooltip-title">${escapeHtml(d.label)} (Avg of ${d.activeDays}d)</div>
        <div class="chart-tooltip-row">
          <span class="chart-tooltip-label"><span class="polarity-dot polarity-dot--productive"></span>Avg Productive</span>
          <span class="chart-tooltip-val">${formatDuration(d.avgProductiveMs)}</span>
        </div>
        <div class="chart-tooltip-row">
          <span class="chart-tooltip-label"><span class="polarity-dot polarity-dot--unproductive"></span>Avg Distracted</span>
          <span class="chart-tooltip-val">${formatDuration(d.avgUnproductiveMs)}</span>
        </div>
        <div class="chart-tooltip-row">
          <span class="chart-tooltip-label">Avg Total</span>
          <span class="chart-tooltip-val">${formatDuration(d.avgTotalMs)}</span>
        </div>
      `;
      tip.classList.add('is-visible');
    });

    grp.addEventListener('mousemove', (evt) => {
      const boxRect = box.getBoundingClientRect();
      positionTooltip(box, tip, evt.clientX - boxRect.left, evt.clientY - boxRect.top);
    });

    grp.addEventListener('mouseleave', () => {
      if (bg) bg.setAttribute('fill', 'transparent');
      tip.classList.remove('is-visible');
    });
  });
}

/**
 * Renders horizontal proportional breakdown bars per category.
 */
export function renderCategoryBars(container, byCategory = []) {
  if (!container) return;
  if (!byCategory || byCategory.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="empty-state-title">No categories recorded</div></div>`;
    return;
  }

  const maxMs = Math.max(1, byCategory[0].timeMs);
  container.innerHTML = `<div class="cat-bars-list">${byCategory.slice(0, 8).map((cat) => {
    const pct = Math.max(3, Math.round((cat.timeMs / maxMs) * 100));
    return `
      <div class="cat-bar-row">
        <div class="cat-bar-meta">
          <span class="cat-bar-name">
            <span class="cat-color-dot" style="background:${escapeHtml(cat.color)};"></span>
            <span>${escapeHtml(cat.categoryName)}</span>
            <span class="muted" style="font-size:11px;">(${cat.domainsCount})</span>
          </span>
          <span class="mono" style="font-size:12px;">
            ${formatDuration(cat.timeMs)}
            <span class="muted">(${cat.sharePct.toFixed(0)}%)</span>
          </span>
        </div>
        <div class="prop-bar-track">
          <div class="prop-bar-fill" style="width:${pct}%;background:${escapeHtml(cat.color)};"></div>
        </div>
      </div>
    `;
  }).join('')}</div>`;
}

/**
 * Renders a compact 14-day bar sparkline inside the Site Detail Slide-Over Drawer.
 */
export function renderSparkline(container, dailySeries = [], color = COLORS.trend) {
  if (!container) return;
  const maxMs = Math.max(60_000, ...dailySeries.map((d) => d.timeMs || 0));
  const width = 360;
  const height = 104;
  const padTop = 8;
  const padBottom = 22;
  const plotH = height - padTop - padBottom;
  const n = Math.max(1, dailySeries.length);
  const slotW = width / n;
  const barW = Math.max(8, Math.min(18, slotW * 0.65));

  const bars = dailySeries.map((d, i) => {
    const x = i * slotW + (slotW - barW) / 2;
    const h = d.timeMs > 0 ? Math.max(3, (d.timeMs / maxMs) * plotH) : 2;
    const y = padTop + plotH - h;
    const fill = d.timeMs > 0 ? color : 'rgba(255,255,255,0.08)';
    const showLbl = i === 0 || i === Math.floor(n / 2) || i === n - 1;
    const lbl = showLbl
      ? `<text x="${(x + barW / 2).toFixed(1)}" y="${height - 5}" text-anchor="middle" fill="${COLORS.axis}" font-size="10.5" font-family="var(--font-mono)">${formatShortDay(d.dateKey)}</text>`
      : '';
    return `
      <g class="spark-bar" data-idx="${i}">
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2.5" fill="${fill}" />
        ${lbl}
      </g>
    `;
  }).join('');

  container.innerHTML = `
    <div class="chart-box" style="min-height:${height}px;">
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}">${bars}</svg>
    </div>
  `;

  const box = container.querySelector('.chart-box');
  const tip = ensureTooltip(box);

  box.querySelectorAll('.spark-bar').forEach((g) => {
    const d = dailySeries[Number(g.dataset.idx)];
    g.addEventListener('mouseenter', () => {
      tip.innerHTML = `
        <div class="chart-tooltip-title">${formatShortDay(d.dateKey)}</div>
        <div class="chart-tooltip-row"><span>Time</span><span class="chart-tooltip-val">${formatDuration(d.timeMs, 'detailed')}</span></div>
        <div class="chart-tooltip-row"><span>Visits</span><span class="chart-tooltip-val">${d.visits}</span></div>
      `;
      tip.classList.add('is-visible');
    });
    g.addEventListener('mousemove', (evt) => {
      const boxRect = box.getBoundingClientRect();
      positionTooltip(box, tip, evt.clientX - boxRect.left, evt.clientY - boxRect.top);
    });
    g.addEventListener('mouseleave', () => tip.classList.remove('is-visible'));
  });
}
