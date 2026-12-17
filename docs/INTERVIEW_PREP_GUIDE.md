# Tempo — Complete Interview Preparation Guide (150 Q&A + Pitch Scripts)

Master technical and behavioral guide prepared strictly from **Tempo's verified source code**. Every answer explains *why*, *how*, and *where* in the codebase rather than giving superficial one-liners.

---

## Part 1: Interview Pitch Scripts & Personal Storytelling

### How to Explain This Project in a 2-Minute Interview
> "I built **Tempo**, a 100% local, privacy-first Personal Website Activity and Productivity Tracker implemented as a **Google Chrome Manifest V3 Extension** paired with a **6-view dark-theme Analytics Dashboard** and a **Toolbar Popup**.
>
> Standard web apps cannot monitor browsing across other Chrome tabs because of the browser's Same-Origin Policy, so Tempo runs an event-driven MV3 Service Worker (`serviceWorker.js`) using `chrome.tabs`, `chrome.windows`, `chrome.idle`, and `chrome.alarms`. Instead of trusting naive in-memory `setInterval` timers—which Chrome kills after ~30 seconds—Tempo persists its active session in `chrome.storage.session`, serializes concurrent browser events through a promise-chain mutex (`withLock`), deducts idle wait windows, caps overnight laptop sleep gaps at 180 seconds, filters accidental under-5-second tab bounces, and splits durations accurately across hour and midnight boundaries.
>
> All activity is stored strictly on the user's device inside `chrome.storage.local` as date-sharded `day_YYYY-MM-DD` records, structurally locked down with Content Security Policy `connect-src 'none'` so zero browsing data can ever leave the browser. Because records store raw hourly milliseconds per domain rather than pre-baked category totals, reclassifying any website or adding wildcard rules dynamically recalculates all historical KPIs, Focus Scores, and interactive SVG charts immediately. The pure tracking, parsing, time-splitting, categorization, and analytics engine is verified by **23 unit tests** in Node.js with zero external runtime dependencies."

### How to Explain This Project in a 5-Minute Deep-Dive
1. **Minute 1 — Problem & Why MV3 Extension:** Explain Same-Origin isolation, why manual timers fail, and why commercial cloud trackers risk exposing sensitive browsing histories.
2. **Minute 2 — Background Lifecycle & Reliability (`serviceWorker.js` & `trackerCore.js`):** Walk through MV3 worker suspension (~30s), `chrome.storage.session` persistence, `withLock()` race-condition prevention, 1-minute `chrome.alarms` pulse, `FLUSH_NOW` on UI open, idle deduction, and `180s` sleep-gap capping.
3. **Minute 3 — Data Modeling & Dynamic Recalculation (`storage.js`, `categorizer.js`, `analytics.js`):** Explain date-sharding (`day_YYYY-MM-DD`), why categories are evaluated dynamically at read time via the 7-step precedence engine (`custom domain → wildcard → built-in 160+ → parent → heuristics → neutral`), and `categoryCache` memoization.
4. **Minute 4 — Frontend Visualization, Security & Portability (`charts.js`, `dashboard.js`, `manifest.json`):** Explain custom zero-library SVG charts with clamped tooltips, Slide-Over Drawer, Day/Week/Month History calendar, RFC-4180 CSV + JSON backup validation, CSP `connect-src 'none'`, `escapeHtml()` XSS defense, and dual `chrome.storage.local` / `localStorage` preview support.
5. **Minute 5 — Testing, Trade-offs & Future Roadmap:** Explain separating pure modules so `node --test` verifies all 23 edge cases in ~260ms, honest limitations (client-side only, domain-level rather than URL-path-level classification), and next steps (GitHub Actions CI, Playwright E2E, optional focus nudges).

### How to Answer: "What Was Your Contribution?"
:::callout-template [YOUR INPUT REQUIRED — DO NOT INVENT UNTRUE EXPERIENCE]
Because AI assistance helped build Tempo in this workspace, **be completely honest and authentic** in interviews—only claim personal actions you actually verified, studied, tested, or customized yourself:
- **Example authentic framing if you guided, reviewed, tested, and customized it:** *"I defined the product requirements—8 core tracking, categorization, analytics, and strict local-privacy guarantees—guided the architecture, tested the unpacked extension live inside my own Chrome browser, verified the code and GitHub setup, and [add any specific feature, rule, or UI tweak you personally modified or plan to customize]."*
- **Action step before your interview:** Read Volume II (`docs/source/vol2.md` / PDF), run `node --test tests/*.test.mjs` yourself, load the extension in Chrome, and modify at least 1–2 files yourself (for instance adding custom sites to `BUILT_IN_DOMAIN_RULES` or adding a new unit test) so you have firsthand debugging ownership to describe!
:::

### How to Answer: "Why Did You Select These Technologies?"
- **Vanilla ES Modules + HTML5/CSS3 (Zero Frameworks/Bundlers):** Zero `npm install` or webpack friction for a personal Chrome extension, instant popup startup, tiny ~87 KB unpacked footprint, and strict CSP compatibility with zero CDN dependencies.
- **Custom Inline SVG Charts vs. Chart.js/D3:** Tempo renders bounded timelines (24 hours or 7–31 days). Lightweight custom SVG provides crisp Retina scaling, DOM click/hover bindings, zero bundle bloat, and complete dark-theme control.
- **Manifest V3 + `chrome.storage.local`:** Mandatory modern Chrome extension platform; date-sharded key-value storage keeps 1-minute writes tiny (~2 KB) and enforces 100% device-local privacy without a server.
- **Node.js `node:test`:** Native built-in unit testing in Node 22 keeps the repository free of `node_modules` while still enforcing strict automated verification.

### How to Answer: "What Challenges Did You Face?"
*(Every technical challenge below exists in Tempo's codebase; `[YOUR INPUT REQUIRED]` marks where you should mention how you personally verified or tested it.)*
1. **MV3 Service Worker Suspension:** Chrome kills inactive background workers after ~30 seconds, wiping ordinary JS variables. Solved via `chrome.storage.session` persistence, synchronous top-level listener registration, and 1-minute `chrome.alarms` flushes.
2. **Concurrent Event Race Conditions:** Rapid tab/window switches fire overlapping events. Solved via `withLock()` promise queue serialization in `serviceWorker.js`.
3. **Sleep & Bounce Distortion:** Laptop lid-close overnight or accidental 1-second tab clicks skew analytics. Solved in `trackerCore.js` via `180s` tick capping, `deductIdle` window subtraction, and a `5s` URL-unchanged bounce filter.
4. **Live Historical Reclassification:** Reclassifying a site shouldn't mutate past logs destructively. Solved by storing per-domain `hourlyMs` and evaluating `categorizeDomain()` dynamically on read.
5. **Visual Polish & CSP Debugging (`[YOUR INPUT REQUIRED: mention testing in your Chrome]`):** Eliminated inline event handlers (`onerror`/`onclick`), fixed `/favicon.ico` 404s, tightened opaque tooltip contrast, and verified responsive layout across desktop and narrow viewports.

---

## Part 2: 50 Beginner-Level Questions & Detailed Answers

1. **Q (B01): What is Tempo in simple words?**
   **A:** Tempo is a personal Google Chrome Extension and dark-theme analytics dashboard that automatically tracks which websites you visit, how many times you open them, and how long you actively spend on each site—storing 100% of that data privately on your own computer.

2. **Q (B02): Why does Tempo need a Chrome Extension instead of just a normal website?**
   **A:** Web browsers enforce the Same-Origin Policy so one website tab cannot spy on what is open in your other tabs. A Chrome Extension with explicit user-approved `tabs`, `idle`, and `storage` permissions is allowed by Chrome to observe focused tab domains safely across your browser.

3. **Q (B03): What programming languages are used in Tempo?**
   **A:** Tempo is built with three core web languages: **HTML5** for page structure (`dashboard.html`, `popup.html`), **CSS3** for obsidian dark styling (`styles/*.css`), and **JavaScript (ES2022+)** for background tracking, analytics math, SVG charts, and tests—plus **JSON** for configuration (`manifest.json`) and storage.

4. **Q (B04): What is `manifest.json` and why is it mandatory?**
   **A:** `manifest.json` is the ID card and blueprint of every Chrome Extension. It tells Chrome the extension's name, version (`"manifest_version": 3`), which background script to run (`serviceWorker.js`), which HTML popup to open (`popup.html`), which icons to show, and which permissions and security rules apply.

5. **Q (B05): What is the difference between `popup.html` and `dashboard.html`?**
   **A:** `popup.html` is a compact `384px` quick-glance popover anchored to Chrome's toolbar icon showing your current active site, live timer, Focus ring, and Top 5 sites today. `dashboard.html` opens as a full browser tab with 6 rich views: Daily Dashboard, Website Analytics, Visual Reports, Activity History, Categories & Rules, and Settings & Privacy.

6. **Q (B06): Does Tempo use a database server like MySQL or MongoDB?**
   **A:** No. Tempo intentionally has zero backend server and zero external database. All browsing data stays inside your browser's local device storage (`chrome.storage.local`), or `window.localStorage` when running in standalone preview mode outside Chrome.

7. **Q (B07): How does Tempo protect user privacy?**
   **A:** First, Tempo sends zero data over the internet—structurally enforced by Chrome's Content Security Policy (`connect-src 'none'`). Second, it requests minimal permissions (no `<all_urls>` or webpage content injection). Third, it ignores internal browser pages (`chrome://`, `file://`) and lets users exclude specific domains like banking sites.

8. **Q (B08): What is a domain vs. a full URL, and which does Tempo store?**
   **A:** A full URL looks like `https://www.github.com/user/repo/issues/42?sort=new`, whereas the domain is just `github.com`. Tempo extracts and stores normalized domains via `extractDomain()` (stripping `www.` while keeping meaningful subdomains like `docs.google.com` vs. `mail.google.com`) rather than full query strings, keeping storage compact and clean.

9. **Q (B09): What are the three productivity polarities in Tempo?**
   **A:** Every domain maps to one of three polarities defined in `constants.js`: **Productive** (green `#22C55E` — coding, docs, learning, work, design), **Unproductive** (coral `#F43F5E` — social media, entertainment, gaming, shopping, distractions), or **Neutral** (slate `#64748B` — search, email/messaging, news, uncategorized).

10. **Q (B10): How is the Focus Score calculated?**
    **A:** `computeFocusScore(productiveMs, unproductiveMs)` in `src/shared/analytics.js` computes `Math.round((productiveMs / (productiveMs + unproductiveMs)) * 100)`. Neutral time like Google Search or Gmail is excluded from the denominator so everyday utilities don't artificially drag your Focus Score down.

11. **Q (B11): What happens if you only visited Neutral websites today?**
    **A:** `productiveMs + unproductiveMs` equals `0`, so `computeFocusScore()` returns `null` rather than dividing by zero (`NaN`), and the Donut Chart cleanly displays `"—"` with `"Neutral Only"`.

12. **Q (B12): Why does Tempo store durations in milliseconds instead of minutes or text strings?**
    **A:** Storing integers in milliseconds (`1 second = 1,000 ms`, `1 minute = 60,000 ms`) avoids rounding errors when summing tiny 12-second or 45-second tab switches across weeks and months, and lets `formatDuration()` format the exact total cleanly at display time.

13. **Q (B13): What is an ES Module (`import` / `export`)?**
    **A:** ES Modules are JavaScript's built-in way to split large programs into clean reusable files. A module exports functions (`export function extractDomain(...)`) and other files import them (`import { extractDomain } from '../shared/domain.js'`) without needing extra bundlers like Webpack.

14. **Q (B14): What is the DOM (Document Object Model)?**
    **A:** The DOM is Chrome's live in-memory tree of HTML elements (`<div>`, `<button>`, `<table>`, `<svg>`). When `dashboard.js` switches from Daily Dashboard to Website Analytics, it updates `#view-root`'s DOM dynamically without reloading the page.

15. **Q (B15): What is JSON?**
    **A:** JSON (**JavaScript Object Notation**) is a lightweight human-readable text format using key-value pairs (`{"paused": false, "idleTimeoutSec": 60}`). Tempo uses JSON for `manifest.json`, local storage records, and downloadable full backups.

16. **Q (B16): What is CSV and where is it used in Tempo?**
    **A:** CSV (**Comma-Separated Values**) stores spreadsheet rows as comma-delimited text lines. In **Website Analytics**, clicking **Export CSV** calls `serializeSitesToCsv()` so you can open your ranked website report in Excel or Google Sheets.

17. **Q (B17): What is an SVG and why does Tempo use SVGs for charts?**
    **A:** SVG (**Scalable Vector Graphics**) draws shapes mathematically (`<rect>`, `<circle>`, `<path>`) instead of fixed pixel grids. SVGs stay razor-sharp on high-DPI Retina screens and let `charts.js` attach mouse hover tooltips directly onto individual chart bars.

18. **Q (B18): What happens if the user is away from the keyboard?**
    **A:** Tempo configures `chrome.idle` (default `60s`). When the OS reports `'idle'` or `'locked'`, Tempo stops tracking and rewinds by the idle timeout (`deductIdle: true`) so staring away from your computer never inflates browsing time.

19. **Q (B19): What happens if you switch away from Chrome to VS Code or Word?**
    **A:** Chrome fires `chrome.windows.onFocusChanged` with `WINDOW_ID_NONE`. `reconcileTrackingState()` immediately flushes the elapsed Chrome seconds and stops counting until you bring a Chrome window back into focus.

20. **Q (B20): Does Tempo track `chrome://extensions/` or local `file://` pages?**
    **A:** No. `extractDomain()` checks `ALLOWED_PROTOCOLS = new Set(['http:', 'https:'])` and returns `null` for `chrome://`, `chrome-extension://`, `about:`, `edge://`, `devtools://`, and `file://`.

21. **Q (B21): How can a user pause tracking temporarily?**
    **A:** By clicking **Pause** in the Toolbar Popup header, the Dashboard sidebar status card, or turning off **Automatic Tracking** in **Settings & Privacy**. All three send `SET_PAUSED` to the Service Worker, flush active seconds, clear tracking, and display an amber `OFF` badge.

22. **Q (B22): How do you change a website's category if you use YouTube for studying?**
    **A:** Use the inline category dropdown next to `youtube.com` in the Popup, Dashboard, Analytics table, or Site Detail Drawer—or add a rule under **Categories & Rules**. Switching it to *Learning & Education* updates all past and future charts instantly.

23. **Q (B23): What is a wildcard pattern rule?**
    **A:** A flexible rule using `*` as a placeholder—for example, `*.edu` matches every university domain (`mit.edu`, `cs.stanford.edu`), and `docs.*` matches subdomains starting with `docs.`. Implemented safely in `matchesPattern()` inside `domain.js`.

24. **Q (B24): What does "Excluded Domains" do in Settings & Privacy?**
    **A:** Any domain or wildcard pattern added to `settings.excludedDomains` (like `localhost` or `mybank.com`) is matched by `isDomainExcluded()` and completely skipped during tracking—no visits or seconds are recorded for it.

25. **Q (B25): What is Preview Mode (`sampleData.js`)?**
    **A:** When you open `dashboard.html` or `popup.html` directly over HTTP/file outside an installed Chrome Extension (`isExtensionContext() === false`), `storage.init()` seeds 30 days of realistic deterministic sample browsing data into `window.localStorage` so you can test every chart safely.

26. **Q (B26): Does Preview Mode sample data overwrite real browsing when installed in Chrome?**
    **A:** No! Inside Chrome Extension context (`isExtensionContext() === true`), `storage.init()` starts cleanly from zero. Users can optionally click **Settings & Privacy → Load Sample Data** only if they explicitly want demo data.

27. **Q (B27): What are the 6 views inside Tempo's Dashboard?**
    **A:** (1) **Dashboard** (daily summary), (2) **Website Analytics** (ranked table + Site Detail Drawer), (3) **Visual Reports** (7/14/30d trends, weekday averages, category bars), (4) **Activity History** (Day/Week/Month), (5) **Categories & Rules**, and (6) **Settings & Privacy**.

28. **Q (B28): What is the Site Detail Slide-Over Drawer?**
    **A:** Clicking any domain name opens a right-hand drawer (`#site-drawer`) displaying the site's current category override dropdown, all-time tracked hours, total visits, average session duration, peak hour of the day, a 14-day bar sparkline, and an Exclude toggle.

29. **Q (B29): How can a user start fresh and wipe their data?**
    **A:** In **Settings & Privacy → Backup & Cleanup**, clicking **Clear Today's Logs** deletes only today's `day_YYYY-MM-DD` shard, while **Erase All Browsing Data** clears all daily logs while keeping custom rules and categories intact—both protected by an in-app confirmation modal.

30. **Q (B30): What is Git?**
    **A:** Git is free local version-control software that tracks file changes over time via saved snapshots ("commits") inside a hidden `.git/` folder on your computer.

31. **Q (B31): What is the difference between Git and GitHub?**
    **A:** Git is the local command-line version-control tool running offline on your machine; GitHub (`github.com`) is the cloud platform hosting Git repositories online for backup and sharing.

32. **Q (B32): What is `.gitignore` and what does Tempo put inside it?**
    **A:** `.gitignore` lists files Git must skip so clutter or binaries aren't committed. Tempo's `.gitignore` ignores `.DS_Store`, `Thumbs.db`, `*.log`, `node_modules/`, and `*.zip` (so `tempo-activity-tracker.zip` isn't duplicated inside Git).

33. **Q (B33): What is a commit in Git?**
    **A:** A commit is a permanent checkpoint of staged file changes with a unique hash ID (`ba0562f`), author info, timestamp, and message describing what changed.

34. **Q (B34): What is a branch in Git?**
    **A:** A branch (`main`, `feature/focus-nudge`) is an independent parallel workspace inside the repository so you can build new features without risking breaking stable `main` code.

35. **Q (B35): What is `README.md`?**
    **A:** A Markdown file displayed as the homepage of a GitHub repository explaining what the project does, its architecture, how to install it, and how to run tests.

36. **Q (B36): How do you install an unpacked Chrome extension from GitHub?**
    **A:** Clone or download & unzip the repository, open `chrome://extensions/`, enable **Developer mode**, click **Load unpacked**, and select the folder containing `manifest.json`.

37. **Q (B37): What is unit testing?**
    **A:** Unit testing automatically verifies small isolated functions (like `extractDomain` or `splitIntervalByDayAndHour`) with known inputs and expected outputs using assertions.

38. **Q (B38): How do you run Tempo's automated tests?**
    **A:** Run `node --test tests/*.test.mjs` inside the project root directory. All **23 unit tests** run under Node.js's built-in test runner in under a second with zero `npm install`.

39. **Q (B39): What are CSS Variables (Custom Properties)?**
    **A:** Reusable named styling values defined once (like `--prod-chart: #34D399;` in `styles/tokens.css`) and referenced across stylesheets (`color: var(--prod-chart)`).

40. **Q (B40): What does "responsive design" mean in Tempo?**
    **A:** Layout adapts smoothly across screen sizes: above `860px` a persistent left sidebar appears; below `860px` it collapses into a mobile top bar + slide-out drawer with backdrop, and grids stack from 4 columns → 2 → 1.

41. **Q (B41): What is `tabular-nums` in CSS and why use it?**
    **A:** `font-variant-numeric: tabular-nums` forces every numeral (`0–9`) to take equal horizontal width so live clocks (`04:12`) and ranked analytics columns line up neatly without jittering.

42. **Q (B42): What is an HTML entity escape (`escapeHtml`)?**
    **A:** Replacing special HTML characters like `<` and `>` with `&lt;` and `&gt;` so untrusted text (like a website's `<title>`) renders safely as text instead of running code.

43. **Q (B43): What is a Promise in JavaScript?**
    **A:** A JavaScript object representing the eventual completion or failure of an asynchronous task (like reading disk storage), letting code wait cleanly with `await`.

44. **Q (B44): What is the difference between `const` and `let`?**
    **A:** `const` declares a variable binding that cannot be reassigned (our default choice for functions, objects, constants), while `let` is used when a variable value must change inside loops or state updates (`let cursor = startMs`).

45. **Q (B45): What does `chrome.tabs` permission allow?**
    **A:** It lets `serviceWorker.js` query the currently active tab in a focused Chrome window and read its `url` and `title` when tabs switch or update.

46. **Q (B46): Why does `manifest.json` request `"unlimitedStorage"`?**
    **A:** Standard `chrome.storage.local` enforces a 10 MB cap. Adding `"unlimitedStorage"` ensures years of daily `day_YYYY-MM-DD` records never fail to save.

47. **Q (B47): What is the `"favicon"` permission used for?**
    **A:** It unlocks Chrome's internal `/_favicon/` endpoint (`chrome.runtime.getURL('/_favicon/')`), allowing `icons.js` to display website icons straight from Chrome's local browser cache with zero network requests.

48. **Q (B48): What happens when a site has no cached favicon in Chrome?**
    **A:** The `<img>` triggers an `error` event caught by `bindFaviconFallbacks()`, which hides the broken image and reveals the deterministic 2-letter colored monogram badge.

49. **Q (B49): What keyboard shortcuts exist in Tempo's Dashboard?**
    **A:** Pressing `/` focuses the search input in **Website Analytics** or **Categories & Rules**; pressing `Esc` closes the Site Detail Drawer, confirmation modal, or mobile sidebar.

50. **Q (B50): Can someone else see my browsing history if they look at my GitHub repo?**
    **A:** No—for two reasons: first, your browsing logs never enter the GitHub repository folder (they reside purely in Chrome's local profile storage on your machine); second, `SuryaDev2026/tempo-activity-tracker` is a **Private** repository.

---

## Part 3: 50 Intermediate-Level Questions & Detailed Answers

1. **Q (I01): Why do `setInterval` timers fail in Chrome Extension Manifest V3?**
   **A:** Unlike Manifest V2 persistent background pages, MV3 Service Workers are ephemeral—Chrome terminates the worker process after roughly 30 seconds of idle inactivity, destroying all RAM variables and `setInterval` handles. Tempo uses `chrome.alarms` (`periodInMinutes: 1`) + `chrome.storage.session` instead.

2. **Q (I02): How does Tempo survive MV3 service worker suspension without losing active tab time?**
   **A:** Every time tracking starts or flushes, `serviceWorker.js` persists `activeSession` (`tabId`, `windowId`, `domain`, `url`, `title`, `startedAt`, `lastFlushedAt`) inside `chrome.storage.session`. When Chrome kills and later wakes the worker via an alarm or tab switch, `loadSessionState()` restores `activeSession` seamlessly.

3. **Q (I03): Why are all `chrome.*` event listeners registered synchronously at the top level of `serviceWorker.js`?**
   **A:** Chrome only dispatches an event that woke a sleeping Service Worker to listeners registered synchronously during the initial script evaluation tick. Registering them inside an `async` `.then()` callback causes Chrome to miss wake-up events.

4. **Q (I04): Explain how `withLock()` prevents race conditions in `serviceWorker.js`.**
   **A:** `withLock(task)` chains every incoming task onto a single module-level promise (`const run = mutexQueue.then(() => task()); mutexQueue = run.catch(...);`). Even if `tabs.onActivated`, `tabs.onUpdated`, and `windows.onFocusChanged` fire within milliseconds, each runs strictly sequentially so read-modify-write storage updates never overwrite each other.

5. **Q (I05): Why does `withLock` attach `.catch(...)` onto `mutexQueue`?**
   **A:** If one queued task throws an unexpected error and `mutexQueue` held a rejected Promise without `.catch()`, every subsequent `mutexQueue.then(...)` for the rest of the worker's lifetime would stay stuck rejected! Catching errors on the queue pointer logs the failure while keeping future tasks running.

6. **Q (I06): How does `StorageAdapter` in `src/shared/storage.js` support both Extension and Browser Preview modes?**
   **A:** `isExtensionContext()` checks `typeof chrome !== 'undefined' && chrome.storage?.local && chrome.runtime?.id`. When `true`, `rawGet`/`rawSet`/`rawRemove` call `chrome.storage.local`; when `false`, they fall back to `window.localStorage` prefixed with `tempo_local_v1_` and dispatch a custom `tempo:storage-changed` window event.

7. **Q (I07): Why did you shard daily data by `day_YYYY-MM-DD` instead of storing a single `history` JSON key?**
   **A:** A single monolithic object grows continuously and forces Chrome to serialize/write the entire multi-month dataset on every 60-second flush. Sharding by calendar day keeps every flush write tiny (~2 KB), enables partial range reads (`storage.getDays(last7Keys)`), and allows single-day deletion in O(1).

8. **Q (I08): Why isn't the category name saved inside `day_YYYY-MM-DD`?**
   **A:** Saving resolved categories into historical daily logs would freeze old data under outdated categories whenever you reclassify a site. Storing raw `timeMs`, `visits`, and `hourlyMs` per domain lets `aggregatePeriod()` apply current `customRules` dynamically so every past chart and Focus Score updates instantly.

9. **Q (I09): Explain the 7-level classification precedence in `categorizeDomain()`.**
   **A:** (1) Exact match in `customRules.domains`, (2) First matching pattern in `customRules.patterns`, (3) Exact match in `BUILT_IN_DOMAIN_RULES`, (4) Parent domain in `customRules.domains`, (5) Parent domain in `BUILT_IN_DOMAIN_RULES`, (6) Subdomain/TLD/keyword heuristics (`classifyByHeuristic`), and (7) Fallback `neutral / uncategorized`.

10. **Q (I10): How does `categorizer.js` ensure `docs.google.com` is Productive while `mail.google.com` and `google.com` remain Neutral?**
    **A:** `extractDomain()` intentionally preserves subdomains other than `www.`, and `BUILT_IN_DOMAIN_RULES` maps exact keys for `'docs.google.com': 'work'`, `'mail.google.com': 'communication'`, and `'google.com': 'search'`. Because exact built-in lookup (Step 3) runs *before* parent-domain fallback (Step 5), subdomains keep distinct classifications.

11. **Q (I11): How does `getParentDomain()` handle international domains like `news.bbc.co.uk` or `cs.iitb.ac.in`?**
    **A:** Simply slicing the last two segments would wrongly produce `co.uk` or `ac.in`. `getParentDomain()` checks `TWO_PART_TLDS` (`co.uk`, `ac.in`, `com.au`, etc.); when matched, it returns `null` at 3 parts (`bbc.co.uk`) and slices the last 3 parts from deeper subdomains (`news.bbc.co.uk` → `bbc.co.uk`).

12. **Q (I12): How does `matchesPattern()` prevent regex-injection bugs?**
    **A:** Before converting `*` wildcards to `.*`, it escapes all regex metacharacters (`/[.+?^${}()|[\]\\]/g` → `\$&`) and wraps the pattern with `^...$`. Thus `github.com` matches literally and never matches `githubXcom`. It also gives `*.foo.com` special handling so it matches both `sub.foo.com` and `foo.com`.

13. **Q (I13): How does `splitIntervalByDayAndHour()` allocate sessions that cross midnight?**
    **A:** Starting at `cursor = startMs`, it computes `nextHourBoundary` via local `new Date(y, m, d, hour + 1, 0, 0, 0).getTime()`, assigns `min(endMs, nextHourBoundary) - cursor` to `{ dateKey: toDateKey(cursor), hour }`, and advances `cursor` until reaching `endMs`. A `23:55`–`01:10` session yields exact slices across Day 1 hr 23, Day 2 hr 0, and Day 2 hr 1.

14. **Q (I14): Why does `parseDateKey('2026-12-17')` avoid `new Date(dateKey)`?**
    **A:** `new Date('2026-12-17')` is parsed by ECMAScript as **UTC midnight**, which becomes `Dec 16, 16:00` in PST (`UTC-8`), causing off-by-one-day bugs! `parseDateKey()` splits year/month/day integers and invokes `new Date(y, m - 1, d, 0, 0, 0, 0)` explicitly in local time.

15. **Q (I15): How does `computeFlushSlices()` protect against overnight laptop sleep inflating time?**
    **A:** It enforces `maxTickMs = Math.max(idleTimeoutSec * 1000 * 2, 180_000)` (at least 3 minutes). When a computer wakes 8 hours later, any single un-flushed gap above `maxTickMs` is capped (`endMs = startMs + maxTickMs`, `capped: true`).

16. **Q (I16): How does `computeFlushSlices()` handle idle deduction?**
    **A:** When `chrome.idle.onStateChanged` fires `'idle'` or `'locked'`, `serviceWorker.js` calls `flushSession(..., { deductIdle: true })`. `computeFlushSlices()` subtracts `idleTimeoutSec * 1000` from `nowMs` (clamped at `startMs`), ensuring the waiting period before idle triggers isn't credited as browsing.

17. **Q (I17): Explain `shouldCountVisit()` and the 5-second quick-bounce filter.**
    **A:** Staying on the same active domain (`prevSession.domain === nextDomain`) returns `false` so SPA route clicks inside GitHub or YouTube don't inflate visit counts. Returning to the previous domain within `5000ms` to the exact same URL (`lastLeave.url === nextUrl`) also returns `false` to ignore accidental misclick tab flips.

18. **Q (I18): Why do `popup.js` and `dashboard.js` send `FLUSH_NOW` upon opening?**
    **A:** Between 1-minute `chrome.alarms` pulses, up to 59 seconds of active browsing on the current tab haven't yet been written to `storage.local`. Sending `FLUSH_NOW` forces `reconcileTrackingState()` to persist up-to-the-second data right before the UI reads storage.

19. **Q (I19): Why does `chrome.runtime.onMessage.addListener` return `true` in `serviceWorker.js`?**
    **A:** Because `withLock(...)` runs asynchronously! Returning `true` signals Chrome to keep the IPC reply channel open until `sendResponse(res)` executes after async storage operations finish.

20. **Q (I20): How does `aggregatePeriod()` optimize performance when summarizing 30 days of browsing?**
    **A:** It creates a local `categoryCache = new Map()` for the duration of the aggregation pass so `categorizeDomain()` runs once per unique domain instead of repeating 160-rule/wildcard checks for every day record.

21. **Q (I21): How does `renderAnalyticsView()` keep typing smooth in the search box without losing focus?**
    **A:** In `dashboard.js`, the `input` listener updates `state.analyticsSearch`, records `selectionStart`, re-renders the view, and immediately calls `.focus()` and `.setSelectionRange(pos, pos)` on the newly rendered `#analytics-search-input`. *(Note: an alternative optimization is updating only `#analytics-tbody` directly.)*

22. **Q (I22): How does `charts.js` ensure chart tooltips stay readable and never overflow the container?**
    **A:** First, `.chart-tooltip` uses solid `#141923` background with `z-index: 45` so underlying bars never bleed through. Second, `positionTooltip()` runs on both `mouseenter` and `mousemove`, flipping horizontally left when `pointerX + 14 + tipWidth > rect.width` and clamping both axes within `.chart-box`.

23. **Q (I23): How does the Activity History Month Productivity Calendar work?**
    **A:** `getMonthRange(year, monthIndex0)` computes total days in the month and `firstWeekdayMon0` (padding blank grid cells before the 1st of the month so Monday is always column 1). Each day tile renders total duration plus a 3-segment proportional polarity bar, and clicking any tile sets `historyGranularity = 'day'` for instant hourly drill-down.

24. **Q (I24): Explain how `importAllData()` protects against corrupted or malicious backup JSON files.**
    **A:** It checks that `payload.days` exists as an object, matches every key against `/^\d{4}-\d{2}-\d{2}$/`, sanitizes `timeMs` and `visits` to non-negative finite numbers, verifies `hourlyMs` keys are integer hours `0..23`, slices titles to 200 chars, and only removes old keys after building the validated replacement map.

25. **Q (I25): How does RFC-4180 CSV escaping work in `serializeSitesToCsv()`?**
    **A:** `escapeCsvCell()` checks `/[",\r\n]/`. If a cell contains a comma, quote, or newline (e.g., `Work, "Tech"`), it doubles internal quotes (`""`) and wraps the whole cell in quotes (`"Work, ""Tech"""`), preventing broken spreadsheet columns.

26. **Q (I26): Why does `dashboard.js` use event delegation (`document.addEventListener('change', ...)`) for category dropdowns?**
    **A:** Views re-render HTML dynamically whenever filters, timeframes, or sorting change. Delegating `change` and `click` events once on `document` using `evt.target.closest('[data-action=...]')` eliminates duplicate listener leaks and requires zero inline HTML handlers under CSP.

27. **Q (I27): Why did `getDomainBadgeColor()` switch from general hue modulo math to a curated 8-hue array?**
    **A:** General hue arithmetic (`% 310` avoiding `[255..305]`) still produced magenta hues (`~310–330`) on domains like `react.dev`, clashing with the non-purple obsidian design rule. Using `[152, 174, 198, 214, 38, 24, 350, 142]` guarantees every domain deterministically gets emerald, teal, sky, blue, amber, orange, coral, or mint.

28. **Q (I28): How does `sampleData.js` produce consistent 30-day data for preview and tests?**
    **A:** It implements a seeded Linear Congruential Generator (`createPrng(20261217)`) instead of `Math.random()`, plus weekday vs. weekend multipliers (`weightWeekday`, `weightWeekend`), producing repeatable realistic browsing curves across 27 domains ending on the current date.

29. **Q (I29): How does `renderDonutChart()` render partial arc segments cleanly in SVG?**
    **A:** Using `circumference = 2 * Math.PI * r`, each segment sets `stroke-dasharray="${drawLen} ${circumference}"` (subtracting a small `3px` gap between segments) and shifts `stroke-dashoffset` backward by the cumulative arc length, rotated `-90deg` so segments start at 12 o'clock.

30. **Q (I30): How does `dashboard.js` handle deleting a custom category that is still assigned to custom rules?**
    **A:** `storage.removeCustomCategory(categoryId)` scans both `customRules.domains` and `customRules.patterns` and gracefully falls back any rule pointing at the deleted `categoryId` to `'work'`, `'distraction'`, or `'uncategorized'` matching its polarity.

31. **Q (I31): Why are test files named `.test.mjs` instead of `.test.js`?**
    **A:** Node.js treats `.js` as CommonJS unless `"type": "module"` is declared in `package.json`. Naming tests `.test.mjs` forces Node 22 to parse ES Module `import`/`export` syntax directly without adding a `package.json` to the Chrome extension root.

32. **Q (I32): How does `chrome.tabs.onUpdated` avoid firing unnecessary work for background tabs?**
    **A:** Line 317 in `serviceWorker.js` immediately returns (`if (!tab?.active) return;`) and only triggers `reconcileTrackingState()` when `changeInfo.url`, `changeInfo.title`, or `changeInfo.status === 'complete'` changes on the active tab.

33. **Q (I33): How does `chrome.tabs.onRemoved` behave when the user closes an inactive tab vs. the active tab?**
    **A:** It checks `if (activeSession && activeSession.tabId === tabId)` before reconciling, ignoring background tab closures completely while cleanly flushing and updating when the active tab closes.

34. **Q (I34): How does `updateActionBadge()` communicate tracking state on Chrome's toolbar?**
    **A:** When paused it shows `"OFF"` in amber (`#F59E0B`); when `showBadge` is `false` or no trackable site is active it clears text `""`; otherwise it classifies the active domain and sets `"P"` (`#22C55E`), `"U"` (`#F43F5E`), or `"•"` (`#64748B`).

35. **Q (I35): How does `dashboard.js` sync automatically if you change a setting or browse in another tab while Dashboard is open?**
    **A:** `storage.onStorageChanged()` hooks `chrome.storage.onChanged` (in extension mode) or `tempo:storage-changed` (in preview mode). Whenever `local` storage updates while on the Dashboard route (and the user isn't typing in an input/select), `loadAllState()` and `renderCurrentView()` refresh live.

36. **Q (I36): Why does `dashboard.js` toggle `aria-hidden` alongside `.is-open` on `#site-drawer`?**
    **A:** Screen readers and automated accessibility queries (`getByRole('button', { name: 'Close' })`) skip elements inside `aria-hidden="true"` containers even if visually slid onto screen. Setting `aria-hidden="false"` on open and `"true"` on close keeps DOM accessibility aligned with visual state.

37. **Q (I37): What does `chrome.storage.onChanged` inside `serviceWorker.js` handle?**
    **A:** Whenever `settings`, `customRules`, or `customCategories` change in `storage.local` (e.g., from Dashboard Settings), `serviceWorker.js` syncs `chrome.idle.setDetectionInterval(settings.idleTimeoutSec)` and calls `reconcileTrackingState()` to update active exclusions and the toolbar badge.

38. **Q (I38): How does `computeInsights()` determine Peak Focus Window and Most Focused Weekday?**
    **A:** It filters `hourlySeries` to hours with `productiveMs > 0` and sorts descending to pick the peak focus hour; similarly `computeDayOfWeekStats()` averages Mon–Sun across `activeDays > 0` and picks the highest `avgProductiveMs` weekday.

39. **Q (I39): What happens in `popup.js` if `chrome.runtime.sendMessage` runs when the service worker hasn't replied cleanly?**
    **A:** `sendExtensionMessage()` wraps `chrome.runtime.sendMessage` in a Promise checking `if (chrome.runtime.lastError) resolve(null);` and a `try/catch`, so `popup.js` falls back gracefully to reading `storage.local` directly without crashing.

40. **Q (I40): How do you update an already-pushed GitHub repo safely after editing code locally?**
    **A:** Run `node --test tests/*.test.mjs` to ensure zero regressions, review `git status` and `git diff`, stage changes (`git add .`), commit with a clear message (`git commit -m "..."`), and push (`git push`).

41. **Q (I41): How would you resolve a Git merge conflict safely?**
    **A:** Open the conflicted file, examine `<<<<<<<`, `=======`, and `>>>>>>>` markers, keep the intended combined code, remove all three marker lines, re-run `node --test tests/*.test.mjs`, stage (`git add <file>`), and `git commit`.

42. **Q (I42): Why did `tempo-activity-tracker.zip` exclude `tests/` while Git included `tests/`?**
    **A:** End users loading an unpacked extension in Chrome don't need unit tests in the browser extension directory, keeping the distribution `.zip` small (87 KB), whereas developers cloning from GitHub need `tests/` to run `node --test`.

43. **Q (I43): What does `chrome.windows.getLastFocused({ populate: false })` check?**
    **A:** Passing `populate: false` avoids copying all open tabs across every Chrome window unnecessarily; Tempo only inspects `win.focused` and `win.id !== WINDOW_ID_NONE` before querying the active tab of that specific focused window.

44. **Q (I44): How does `renderDrawerContent()` render a site's 14-day sparkline color?**
    **A:** It sets `#34D399` emerald for Productive sites, `#FB7185` coral for Unproductive sites, and `#38BDF8` sky for Neutral sites, passing the site's 14-day daily slices to `renderSparkline()`.

45. **Q (I45): Why does `styles/dashboard.css` include `.sidebar-backdrop` on `<860px` viewports?**
    **A:** When the navigation drawer slides in over mobile screens, `.sidebar-backdrop` dims the underlying dashboard content (`rgba(5, 7, 10, 0.62)`) and gives users an intuitive tap-outside target to close the menu.

46. **Q (I46): What happens if `URL` constructor inside `extractDomain()` receives malformed text like `"not a url"`?**
    **A:** `new URL(trimmed)` throws a `TypeError`, caught by the `try/catch` block which cleanly returns `null` rather than crashing the service worker.

47. **Q (I47): Why does `popup.js` clear and restart `setInterval` only for the live clock (`#popup-live-clock`) instead of persisting time in the popup?**
    **A:** Keeping UI display ticks decoupled from background persistence ensures the popup never writes conflicting time values to `storage.local`—the background service worker remains the single source of truth for recorded time.

48. **Q (I48): How does `clearOlderThan(keepDays)` work in `storage.js`?**
    **A:** It computes `cutoff = addDays(toDateKey(), -(keepDays - 1))`, splits `dayIndex` strings lexicographically (`k < cutoff` works cleanly because `YYYY-MM-DD` sorts identically alphabetically and chronologically!), removes expired `day_*` keys in one call, and writes the trimmed `dayIndex`.

49. **Q (I49): Why does `manifest.json` enforce `style-src 'self' 'unsafe-inline'` while keeping `script-src 'self'` strict?**
    **A:** SVG bars and dynamic progress indicators compute percentage widths (`style="width:69%;"`) and deterministic badge CSS custom properties (`--badge-bg:...`) inline. Keeping `script-src 'self'` blocks arbitrary JS execution while allowing dynamic styling attributes.

50. **Q (I50): What is the difference between `chrome.storage.local` and `window.localStorage` in Chrome Extensions?**
    **A:** `window.localStorage` is synchronous, capped ~5–10 MB, and **unavailable inside MV3 Service Workers** (which have no `window` object). `chrome.storage.local` is async, accessible from both Service Workers and extension HTML pages, supports `"unlimitedStorage"`, and emits `onChanged` events across contexts.

---

## Part 4: 50 Advanced & Scenario-Based Questions & Detailed Answers

1. **Q (A01): Walk through the exact sequence of failures if an MV3 background script naively kept `activeSession` in memory and relied on `setInterval(..., 1000)`.**
   **A:** At `t=0`, user opens `docs.python.org`. At `t=30s`, Chrome suspends the inactive service worker, terminating `setInterval` and losing the in-memory object. At `t=15m`, user clicks `github.com`. Chrome wakes the worker fresh—`activeSession` is `null`, so 14m 30s of documentation reading disappears permanently. Tempo solves this with `chrome.storage.session`, `chrome.alarms` (`1 min`), and `reconcileTrackingState()`.

2. **Q (A02): Even with a promise mutex (`withLock`), what happens across *two separate service worker instances* if Chrome restarts the worker mid-operation?**
   **A:** Because Chrome starts only one Service Worker instance per extension origin at a time, an in-process mutex covers all overlapping IPC/event callbacks within a worker lifetime. However, long-running multi-step `await`s during forced shutdown could drop an unpersisted step; Tempo minimizes that window by calling `saveDaysBatch()` before `saveSessionState()` and persisting `lastFlushedAt` atomically on every tick.

3. **Q (A03): Why might a 1-minute `chrome.alarms` pulse still experience clock drift or gaps, and how does `trackerCore.js` stay accurate?**
   **A:** Chrome throttles `alarms` on battery or during system sleep, so an alarm might fire at 65s or 3 hours after wake instead of 60.0s. Tempo never adds fixed `"60,000ms"` constants! Instead it subtracts real timestamps (`nowMs - lastFlushedAt`) via `Date.now()` and caps gaps `> maxTickMs (180s)` so normal jitter stays exact to the millisecond while sleep never inflates totals.

4. **Q (A04): Explain a subtle edge case with `computeFlushSlices(..., { deductIdle: true })` if the user sets `idleTimeoutSec = 60` and sits idle for 2 minutes before `idle.onStateChanged` fires.**
   **A:** Between `lastFlushedAt` (`t=60s` pulse) and `idle` firing (`t=120s`), `nowMs - idleTimeoutSec*1000` evaluates to `60s`, leaving `endMs <= startMs` (0ms extra added), which is accurate because the user was already inactive since `t=60s`! What if `idle` fired after 15 minutes of deep sleep? Wait—if a pulse ran at `t=60s` and sleep happened before `idle` fired at `t=15m`, `15m - 60s = 14m` would hit the `180s` sleep cap. Tightening `pulse` vs. OS sleep detection (`system` idle vs `locked`) is an interesting area for future refinement.

5. **Q (A05): Suppose `dashboard.html` and `popup.html` are both open simultaneously and the user modifies a rule in one while `serviceWorker.js` flushes storage. How do changes stay consistent?**
   **A:** `chrome.storage.local` updates are atomic per key (`customRules` vs `day_2026-12-17`), so background flushes and UI rule edits touch disjoint keys! Moreover, `chrome.storage.onChanged` notifies both `serviceWorker.js` (to recolor the toolbar badge) and `dashboard.js` (to reload and re-render).

6. **Q (A06): Why doesn't `storage.saveDaysBatch()` overwrite concurrent `visits` vs. `timeMs` updates?**
   **A:** Only `serviceWorker.js` (serialized inside `withLock`) writes `day_YYYY-MM-DD` during normal tracking. UI views only write `settings`, `customRules`, and `customCategories`, or explicit user-triggered `clearDay`/`importAllData` actions.

7. **Q (A07): What happens across Daylight Saving Time (DST) "Spring Forward" (23-hour day) and "Fall Back" (25-hour day) inside `splitIntervalByDayAndHour()`?**
   **A:** `splitIntervalByDayAndHour` computes `nextHourBoundary` using local `new Date(y, m, d, hour + 1, 0, 0, 0).getTime()`. During Spring Forward (01:59 → 03:00), epoch difference is still accurate (`1 minute` + remaining minutes). During Fall Back (repeated 01:00–02:00 hour), `cursor < endMs` terminates cleanly as `segmentEnd = Math.min(endMs, nextHourBoundary)` advances monotonic epoch timestamps, though both repeated `1 AM` intervals aggregate into `hourlyMs["1"]` (up to `7200000ms` total).

8. **Q (A08): How would you support multi-window / split-screen tracking if a user watches YouTube in Window A while coding in Window B?**
   **A:** Currently Chrome reports only one focused OS window (`windows.getLastFocused()`), so Tempo tracks whichever Chrome window currently holds focus. To capture dual-visible Chrome windows, one would query all `windows.getAll({ populate: true })` visible non-minimized windows or inspect `tab.audible` for media playback—with the trade-off of double-counting wall-clock hours if summed naively.

9. **Q (A09): How would you upgrade categorizer accuracy for multi-purpose platforms like `youtube.com` (coding lectures vs. music videos) without violating zero-network privacy?**
   **A:** `serviceWorker.js` already receives `tab.title` (and `tab.url` path)! Extending `categorizeDomain` into `categorizeVisit(domain, title, url)` with optional local keyword rules on `title` (e.g., `"tutorial"`, `"lecture"`, `"MIT"`, `"React"` → Productive) or YouTube channel parsing keeps 100% of logic local while distinguishing educational videos from entertainment.

10. **Q (A10): Analyze the time and space complexity of `aggregatePeriod()` over 365 days and 100 domains/day.**
    **A:** Space for 365 shards × ~50 domains/day is roughly `365 × 5 KB ≈ 1.8 MB`—tiny against `"unlimitedStorage"`. Time complexity is `O(D × S + U log U)` where `D=365`, `S=50` (~18,250 records), and `U` is unique domains (~500). With `categoryCache` memoization, 18,250 iterations take `< 15ms` in V8. At 5+ years (`> 100,000` records), moving heavy aggregation to a Web Worker or caching monthly rollups would keep UI frames at `60fps`.

11. **Q (A11): Why does `dashboard.js` run `renderAnalyticsView()` again on every search keystroke, and what bottleneck appears at 2,000+ unique domains?**
    **A:** Rebuilding the entire `<table>` HTML string and re-binding `bindFaviconFallbacks` on every character works effortlessly for ~30–150 domains, but at 2,000+ rows `innerHTML` parsing + `aggregatePeriod()` recomputation per keystroke would drop frames. Optimization: memoize `agg` across search keystrokes (invalidate only when timeframe or `daysMap` changes), debounce input by `100ms`, and only update `tbody.innerHTML` (or virtualize rows).

12. **Q (A12): What happens if `storage.getDays()` is called with 1,000 date keys in `All Time` mode?**
    **A:** `chrome.storage.local.get(arrayOf1000Keys)` performs one IPC round-trip and reads only existing shards from Chrome's LevelDB backend. However, loading 1,000+ shards into RAM simultaneously grows memory linearly; lazy-loading or pre-aggregating archived months would mitigate multi-year memory growth.

13. **Q (A13): Explain why `manifest.json` includes `object-src 'self'` alongside `script-src 'self'` and `connect-src 'none'`.**
    **A:** Blocking external plugins/embeds (`<object>`, `<embed>`) prevents legacy plugin surfaces from bypassing script policies, `script-src 'self'` blocks remote scripts and inline XSS payloads, and `connect-src 'none'` closes `fetch`, `XHR`, `WebSocket`, and `EventSource` channels globally across all extension pages.

14. **Q (A14): Could a malicious website manipulate `document.title` to inject code into Tempo's Dashboard or CSV export?**
    **A:** Tempo defends against both vectors: (1) HTML injection (`lastTitle` rendered in table tooltip/drawer subtitle) passes through `escapeHtml()`, plus CSP blocks inline scripts/event handlers; (2) What about **CSV Formula Injection** (titles or custom category names starting with `=`, `+`, `-`, `@` opened in Excel)? Currently `escapeCsvCell()` follows RFC-4180 quotes/commas/newlines—an advanced security improvement is prefixing formula-leading characters with `'` or stripping control chars!

15. **Q (A15): Notice `storage.js` deletes old day keys inside `importAllData()`. What happens if `rawSet(toStore)` throws a quota or serialization error right after `rawRemove(removeKeys)`?**
    **A:** If `rawSet` failed mid-import, previous activity would already be removed! Making `importAllData` atomic by reading/keeping a rollback snapshot before `rawRemove` or writing new shards first and only removing obsolete keys afterward eliminates data-loss risk on crash.

16. **Q (A16): Compare Chrome `Incognito` mode behavior for an unpacked MV3 extension.**
    **A:** By default, Chrome disables extensions in Incognito windows unless the user explicitly enables *"Allow in Incognito"* inside `chrome://extensions/` → Details. When disabled, Tempo naturally respects private browsing with zero extra code; if enabled, `manifest.json` doesn't specify `"incognito": "split"`, defaulting to `"spanning"` (sharing the single service worker).

17. **Q (A17): Why does `serviceWorker.js` check `windowId === chrome.windows.WINDOW_ID_NONE`?**
    **A:** On Linux/Windows/macOS, when the user focuses a non-Chrome app (VS Code, Terminal, Finder), Chrome emits `windows.onFocusChanged` with `-1` (`WINDOW_ID_NONE`), or `getLastFocused()` reports `focused: false`. Checking both prevents counting time when Chrome sits open behind another application.

18. **Q (A18): What happens if a user installs Tempo on two laptops signed into the same Google Chrome account?**
    **A:** Tempo deliberately uses `chrome.storage.local` rather than `chrome.storage.sync`. `storage.sync` has a tiny 100 KB quota (only 8 KB per item!) and uploads data to Google servers. Using `storage.local` honors the privacy requirement ("store all data locally on device; do not transmit").

19. **Q (A19): Explain why `shouldCountVisit()` checks `(!nextUrl || !lastLeave.url || lastLeave.url === nextUrl)` inside the 5s bounce window.**
    **A:** If you are on `github.com/org/repo`, accidentally click a `google.com` tab for 2 seconds, and click right back to `github.com/org/repo` (same `url`), you never really started a new session (`false`). If you came back to a *different* URL or waited `>5s`, returning counts cleanly (`true`).

20. **Q (A20): Why does `serviceWorker.js` update `lastFlushedAt: nowMs` when returning `{ updatedSession }` on lines 161–164?**
    **A:** Wait—look carefully at lines 133 and 163 of `serviceWorker.js`! If `computeFlushSlices` capped an 8-hour sleep (`effectiveEndMs = startMs + 180s`), `updatedSession.lastFlushedAt` advances to `nowMs` (`t=8h`) rather than staying back at `startMs + 180s`, preventing the next flush 60s later from re-crediting another capped `180s` for the same sleep gap! That is subtle, crucial defensive logic.

21. **Q (A21): What if a user opens Chrome DevTools undocked in its own separate window while inspecting a website?**
    **A:** An undocked DevTools window becomes the focused window (`devtools://...`), causing `extractDomain('devtools://...')` to return `null` and pause tracking of the underlying webpage while debugging—reasonable for casual browsing, though developers inspecting CSS might expect the inspected tab to stay active.

22. **Q (A22): Explain the trade-off between `charts.js` string-template SVG rendering vs. persistent DOM diffing.**
    **A:** Rebuilding small SVG strings (`24` bars or `30` bars) takes `< 2ms` and keeps `charts.js` simple, stateless, and bug-free with zero virtual-DOM runtime. The trade-off is that hover state resets if the parent view re-renders during a `storage.onStorageChanged` tick—which `dashboard.js` mitigates cleanly by skipping background re-renders if the user is interacting with inputs or non-Dashboard routes.

23. **Q (A23): How does `renderStackedBarChart()` prevent micro-thin segments (`0.2px`) from disappearing visually?**
    **A:** Lines 233–246 enforce `const bh = Math.max(2, prodH)` whenever `prodH > 0`, ensuring even a 30-second productive visit inside a 3-hour day remains visible as a crisp `2px` emerald sliver.

24. **Q (A24): What happens when a user clicks a bar on **Visual Reports → 30 Days**?**
    **A:** The `onBarClick(dateKey)` callback flips `state.route = 'history'`, `state.historyGranularity = 'day'`, `state.historyAnchorDate = dateKey`, updates sidebar active styles, and immediately opens that exact date's 24-hour hourly timeline and visited sites list.

25. **Q (A25): How could Tempo test `serviceWorker.js` end-to-end automatically in CI without manual clicking?**
    **A:** Launch Chromium via Playwright/Puppeteer with `--load-extension=/path/to/tempo-activity-tracker`, open real test pages on a local server, advance fake/short idle timers or verify `chrome.storage.local` via the extension's `serviceWorker()` handle, and assert Dashboard DOM numbers update automatically.

26. **Q (A26): Compare Chrome Web Store distribution vs. `Load unpacked` personal installation.**
    **A:** `Load unpacked` works free and instantly on your own machine (ideal for personal privacy tools), though Chrome shows a minor Developer Mode banner on startup and doesn't auto-update across machines. Chrome Web Store distribution requires a one-time \$5 developer registration, store review (especially justifying `"tabs"` and `"unlimitedStorage"` privacy policies), and provides signed CRX automatic updates.

27. **Q (A27): If you later publish Tempo on the Chrome Web Store, what privacy policy and permissions review items must you address?**
    **A:** Google strictly reviews `"tabs"` permission and requires a prominent Privacy Policy stating that browsing data never leaves the local device (matching our `connect-src 'none'` CSP), plus clear justification why `"unlimitedStorage"` and `"idle"` are necessary for single-purpose productivity analytics.

28. **Q (A28): How does `.gitignore` help security, and what is the procedure if someone accidentally commits a secret token to GitHub?**
    **A:** `.gitignore` prevents untracked files (`.env`, `*.pem`, `*.zip`) from being staged by `git add .`. If a secret is ever pushed to GitHub: (1) **Immediately revoke/rotate the leaked key/token** (assume compromise within seconds), (2) rewrite Git history (`git filter-repo`), and (3) force-push (`git push --force`), never relying merely on a follow-up delete commit.

29. **Q (A29): Why does Tempo avoid `chrome.history` permission?**
    **A:** `chrome.history` grants retroactive access to years of past URLs and search queries *without* knowing active focus time or idle periods. Using real-time `tabs` + `windows` + `idle` tracks **only active time going forward** from installation with far smaller privacy surface.

30. **Q (A30): Scenario: A user reports "Tempo counted 12 hours while I streamed YouTube fullscreen without touching my mouse!" Why did that happen and how could you handle it?**
    **A:** No mouse/keyboard input for 60s causes `chrome.idle` to mark the user `'idle'` and pause tracking—Wait: the *opposite* happens! Watching a 45-minute lecture video fullscreen without touching the mouse would stop counting after 60s! Solution: in `reconcileTrackingState()`, check `activeTab.audible === true` before stopping on `'idle'` (optional setting: *"Keep tracking while audio/video plays"*), while still respecting `'locked'`.

31. **Q (A31): Scenario: A user clicks "Load Sample Data" by accident inside Chrome and wants their real tracking back—what happens?**
    **A:** Look at `storage.loadDemoData()` and `renderSettingsView()`: `loadDemoData()` replaces `day_*` keys and `customRules` after showing a confirmation modal (`openConfirmModal`). An advanced improvement would auto-export or keep a pre-demo snapshot key (`_preDemoBackup`) so users can restore cleanly in 1 click!

32. **Q (A32): Scenario: Two browser profiles on the same laptop both install Tempo. Do their tracking stats mix?**
    **A:** No. Chrome isolates `chrome.storage.local` per Chrome User Profile directory (`Default`, `Profile 1`, etc.), keeping work and personal profiles cleanly separated.

33. **Q (A33): Scenario: A user reclassifies `github.com` in the Site Detail Drawer—why do we call BOTH `renderDrawerContent(domain)` AND `renderCurrentView()`?**
    **A:** `renderCurrentView()` updates the underlying Analytics table or Dashboard KPIs behind the slide-over panel, while `renderDrawerContent(domain)` updates the Drawer's polarity subtitle, sparkline bar color (`#34D399` vs `#FB7185`), and displays the `"Reset to Automatic Category"` button immediately.

34. **Q (A34): Explain how `normalizeDomainInput()` prevents accidental invalid wildcard patterns.**
    **A:** Stripping `https://`, trailing slashes, query parameters, ports, and `www.` ensures if a user pastes `https://www.docs.python.org/3/library/`, it cleanly normalizes to `docs.python.org` before matching or saving to `customRules`.

35. **Q (A35): Why does `serviceWorker.js` wrap `chrome.action.setBadgeText` and `chrome.idle.setDetectionInterval` in `try/catch`?**
    **A:** In headless browsers, early startup ticks, or browser environments missing toolbar UI contexts, action/idle calls can throw transient platform errors. Wrapping cosmetic/auxiliary APIs ensures tracking persistence never fails because a badge call threw.

36. **Q (A36): What happens if a user changes their OS timezone while traveling (e.g., India `IST` → London `GMT`)?**
    **A:** `toDateKey()` always computes local calendar keys from the OS's current timezone offset at the time of each slice. Existing `day_YYYY-MM-DD` shards stay cleanly readable, while new activity records under the traveler's current local clock.

37. **Q (A37): How does `renderStackedBarChart()` choose Y-axis intervals cleanly (`niceMaxMs`)?**
    **A:** Instead of awkward labels like `47m` or `3.17h`, it selects `stepMs` dynamically (`15m` when max <= 1h, `1h` when max <= 4h, else `2h`) and rounds up via `Math.ceil(maxMs / stepMs) * stepMs` so 25/50/75/100% grid lines land on clean human fractions.

38. **Q (A38): Why did `dashboard.html` load 3 separate CSS files (`tokens.css`, `base.css`, `dashboard.css`) instead of 1 giant file?**
    **A:** Modular CSS lets `popup.html` reuse `tokens.css` and `base.css` (badges, switches, buttons, tabular fonts) without downloading or parsing 1,144 lines of Dashboard sidebar/table/drawer CSS rules.

39. **Q (A39): How does Tempo handle websites running on `localhost` during software development?**
    **A:** `extractDomain('http://localhost:3000/app')` returns `'localhost'`, which `BUILT_IN_DOMAIN_RULES` maps to `'coding'` (**Productive**). If a developer prefers not to track local test servers, they can toggle **Exclude from Tracking** in 1 click inside the Drawer or Settings.

40. **Q (A40): How would you add a "Daily Distraction Alert / Soft Blocker" feature cleanly to Tempo?**
    **A:** Inside `reconcileTrackingState()` after flushing `day_YYYY-MM-DD`, compare today's total Unproductive time against `settings.dailyUnproductiveLimitMin * 60_000`. When exceeded on an unproductive domain, show a subtle `"!"` badge or `chrome.notifications` reminder (adding `"notifications"` permission) without breaking local privacy.

41. **Q (A41): How would you migrate Tempo's `day_YYYY-MM-DD` storage if a future v2 feature needed URL-path granularity?**
    **A:** Because `exportAllData()` and `schemaVersion: 1` already exist, a v2 migration inside `onInstalled` (`details.reason === 'update'`) can inspect `schemaVersion`, add optional `paths: {}` sub-objects inside existing `domains` entries non-destructively, and bump `schemaVersion` to `2`.

42. **Q (A42): Why did our Node unit tests run cleanly without mocking `chrome.storage` or `window`?**
    **A:** Because pure algorithmic modules (`domain.js`, `time.js`, `categorizer.js`, `analytics.js`, `trackerCore.js`) take plain JavaScript values as arguments and return plain values—zero dependency injection mocks needed!

43. **Q (A43): What happens if `chrome.storage.session` is unavailable in an older Chromium build?**
    **A:** `getSessionArea()` in `serviceWorker.js` (`return chrome.storage.session || chrome.storage.local;`) automatically falls back to `chrome.storage.local`, preserving full functionality across Chromium derivatives.

44. **Q (A44): Why is `import { ... } from '../shared/...'` safe inside MV3 Service Workers in Chrome 104+?**
    **A:** `"type": "module"` in `manifest.json`'s `"background"` block instructs Chrome to load the Service Worker as a native ES module, supporting static `import` graphs directly from local extension files (`script-src 'self'`).

45. **Q (A45): Explain the difference between `git fetch`, `git pull`, and `git clone`.**
    **A:** `git clone` downloads a brand-new repository from GitHub for the first time; `git fetch` downloads remote metadata/commits safely without modifying your local working files; `git pull` runs `fetch` followed by merging/updating your current local branch.

46. **Q (A46): What is a Pull Request (PR) on GitHub and why use branches + PRs even on solo projects?**
    **A:** A Pull Request proposes merging one branch (`feature/x`) into `main`, displaying line-by-line diffs and running automated checks (`GitHub Actions`) before merging—helping solo developers catch accidental debug logs, failing tests, or secret leaks.

47. **Q (A47): Scenario: You load the unpacked extension in Chrome, edit `categorizer.js` on disk, and test—why didn't the change appear yet?**
    **A:** Chrome caches the running Service Worker script until you click the circular **Reload** icon on the Tempo card inside `chrome://extensions/` (or call `chrome.runtime.reload()`). Always reload the unpacked extension after editing background code!

48. **Q (A48): Scenario: You move the unzipped `tempo-activity-tracker` folder from `Downloads` to `Documents`—what breaks in Chrome?**
    **A:** Chrome links an unpacked extension strictly to its filesystem path. Moving or deleting the folder causes Chrome to mark the extension missing/errored until you click **Load unpacked** again pointing to the permanent `Documents/tempo-activity-tracker` location.

49. **Q (A49): What makes Tempo's architecture suitable for showcasing in software engineering interviews?**
    **A:** It demonstrates real systems thinking in a compact codebase: MV3 ephemeral lifecycle persistence, concurrency control (`withLock`), pure/impure boundary separation for deterministic unit testing, sharded local document design, security-by-construction (`connect-src 'none'`, XSS escaping, RFC-4180 CSV), and zero-dependency custom SVG data visualization.

50. **Q (A50): If a product company interviewer asks "What is the #1 architectural limitation of Tempo today, and how would you evolve it?", what is the strongest answer?**
    **A:** Today Tempo classifies strictly at the **domain level** and stores data strictly on **one Chrome profile** without automated browser E2E tests in CI. Evolving it for power users means adding (1) Playwright E2E + GitHub Actions CI, (2) optional local URL/title keyword classifiers (preserving `connect-src 'none'` privacy), and (3) optional user-encrypted peer/backup sync only if multi-device sync is explicitly requested.
