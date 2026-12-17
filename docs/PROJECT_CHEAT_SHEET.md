# Tempo — Master Project Cheat Sheet

Fast, scannable one-page reference covering every technology, file, schema key, internal message, command, and runtime flow in **Tempo**.

---

## 1. Project Identity & Stack

| Attribute | Verified Value |
| :--- | :--- |
| **App Name** | Tempo — Personal Website Activity & Productivity Tracker |
| **Architecture** | Google Chrome Extension (Manifest V3) + Client-Side Web App Dashboard |
| **Repo** | `SuryaDev2026/tempo-activity-tracker` (`main` branch, Private) |
| **Languages** | HTML5, Vanilla CSS3, Vanilla JavaScript (ES2022+ Modules) |
| **Runtime Dependencies** | **0** (No React, no Tailwind CDN, no Chart.js, no `npm` runtime libs) |
| **Storage** | `chrome.storage.local` (sharded by day), `chrome.storage.session`, `localStorage` (preview fallback) |
| **Security / Privacy** | CSP `connect-src 'none'`, zero `<all_urls>`, zero content scripts, `escapeHtml()` XSS sanitization |
| **Tests** | **23 / 23 passing** via Node.js `v22.23.5` built-in `node --test` |

---

## 2. File Map (29 Source, Asset & Test Files)

| File | Responsibility |
| :--- | :--- |
| `manifest.json` | MV3 declaration, 6 permissions (`tabs`, `storage`, `idle`, `alarms`, `favicon`, `unlimitedStorage`), CSP |
| `dashboard.html` / `popup.html` | Semantic HTML5 UI shells loading ES modules (zero inline scripts) |
| `styles/tokens.css`, `base.css`, `dashboard.css`, `popup.css` | Obsidian dark surface tokens (`#0B0D11`..`#1D232E`), tabular mono numerals, responsive layouts |
| `src/background/trackerCore.js` | Pure `computeFlushSlices` (idle deduction + `180s` sleep cap), `applySlicesToDays`, `shouldCountVisit` (`5s` bounce filter), `incrementVisit` |
| `src/background/serviceWorker.js` | Synchronous MV3 listeners, `withLock()` promise mutex, 1-min `pulse-flush` alarm, badge updates, message handler |
| `src/shared/constants.js` | Storage keys, polarities (`productive`/`unproductive`/`neutral`), 14 built-in categories, defaults |
| `src/shared/domain.js` | `extractDomain` (`http`/`https` only), `getParentDomain`, `matchesPattern`, `isDomainExcluded`, non-purple monogram badges, `escapeHtml` |
| `src/shared/time.js` | Local `YYYY-MM-DD` date arithmetic, `splitIntervalByDayAndHour`, Week/Month ranges, 4 duration formats |
| `src/shared/categorizer.js` | 160+ domain map + 7-step precedence engine (exact custom → pattern → exact built-in → parent → heuristics → neutral) |
| `src/shared/storage.js` | Dual `chrome.storage.local` / `localStorage` adapter, sharded read/write, strict JSON backup import/export |
| `src/shared/analytics.js` | `aggregatePeriod`, `computeFocusScore`, Day-of-Week averages, `computeDomainHistory`, insights, RFC-4180 CSV export |
| `src/shared/sampleData.js` | Deterministic 30-day PRNG sample dataset (seeded automatically only in non-extension preview mode) |
| `src/shared/icons.js` | 17 minimal 1.5px stroke SVG icons + local Chrome `/_favicon/` + monogram fallback |
| `src/ui/charts.js` | Custom SVG Donut, Stacked Bar (hourly/daily + Focus % trendline), Day-of-Week bars, Category bars, Sparkline, clamped tooltips |
| `src/ui/dashboard.js` | 6-view SPA router, live status clock, inline recategorization, Site Detail Drawer, CSV/JSON download, confirmation modal |
| `src/ui/popup.js` | `FLUSH_NOW` on open, live session clock, active-site 1-click override, Focus ring, Top 5 sites |
| `tests/*.test.mjs` | 5 test suites (`domain`, `categorizer`, `time`, `trackerCore`, `analytics`) totaling 23 unit tests |

---

## 3. Storage Keys & Internal Runtime Messages

```text
chrome.storage.local:
  dayIndex         -> ["2026-12-16", "2026-12-17", ...]
  day_YYYY-MM-DD   -> { date, domains: { [domain]: { timeMs, visits, lastVisited, lastTitle, hourlyMs } } }
  settings         -> { paused, idleTimeoutSec: 60, showBadge: true, dailyProductiveGoalMin: 240, dailyUnproductiveLimitMin: 90, excludedDomains: [] }
  customRules      -> { domains: { [domain]: { polarity, categoryId } }, patterns: [{ id, pattern, polarity, categoryId }] }
  customCategories -> [{ id, name, polarity, color, builtIn: false }]

chrome.storage.session:
  tempo_active_session -> { tabId, windowId, domain, url, title, startedAt, lastFlushedAt }
  tempo_last_leave     -> { domain, url, leftAt }

chrome.runtime.sendMessage types:
  FLUSH_NOW        | GET_LIVE_SESSION | SET_PAUSED | UPDATE_SETTINGS
```

---

## 4. Essential Commands

| Task | Command |
| :--- | :--- |
| **Run all 23 unit tests** | `node --test tests/*.test.mjs` |
| **Preview UI locally in browser** | `python3 -m http.server 8765 --bind 127.0.0.1` *(inside repo folder)* |
| **Package clean extension zip** | `zip -r ../tempo-activity-tracker.zip manifest.json dashboard.html popup.html README.md icons styles src` |
| **Check Git status & push updates** | `git status && git add . && git commit -m "Describe change" && git push` |
| **Install in Chrome** | Open `chrome://extensions/` → Enable **Developer mode** → **Load unpacked** → select folder |

---

## 5. Execution Flow in 6 Lines

1. Chrome event (`tabs`, `windows`, `idle`, `alarms`) wakes `serviceWorker.js` → enters `withLock()` mutex queue.
2. `reconcileTrackingState()` verifies `not paused` + `idle === 'active'` + `focused window` + `valid non-excluded http/https domain`.
3. `computeFlushSlices()` applies `idleTimeoutSec` deduction (if idle) + `180s` sleep-gap cap + midnight/hour splitting.
4. `saveDaysBatch()` persists increments to `day_YYYY-MM-DD`; `shouldCountVisit()` increments `+1` visit for new domains (skipping `<5s` bounces).
5. Opening `popup.html` or `dashboard.html` sends `FLUSH_NOW`, reads `day_*` + `customRules`, runs `aggregatePeriod()`, and renders SVG charts.
6. Reclassifying any domain writes `customRules` and immediately recalculates **all** historical dashboards and reports live.
