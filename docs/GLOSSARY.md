# Tempo — Complete A–Z Technical Glossary

Plain-English definitions of every computer science, web, Chrome Extension, Git, and software engineering term used across the **Tempo** project and textbook, paired with where it appears in Tempo.

---

### A
- **Active Tab:** The single webpage tab currently visible in the user's focused Chrome window. Tempo only tracks active tabs (`chrome.tabs.query({ active: true, windowId })`).
- **Algorithm:** A finite, step-by-step recipe for solving a problem—such as `splitIntervalByDayAndHour()` splitting a timestamp span across midnight.
- **API (Application Programming Interface):** A defined contract of functions/messages one piece of software exposes to another (e.g., Chrome's `chrome.tabs` API or Tempo's internal `FLUSH_NOW` message).
- **Array (`[]`):** An ordered list of items indexed starting from `0` (e.g., `dayIndex = ['2026-12-16', '2026-12-17']`).
- **Assertion:** A test statement checking that actual code output matches expected output (`assert.equal(focusScore, 75)`).
- **`async` / `await`:** Modern JavaScript syntax for writing asynchronous storage/browser operations cleanly without blocking the UI.

### B
- **Backend:** Background logic/storage server layer hidden from direct user clicks. Tempo uses no remote backend server—its MV3 Service Worker acts as an on-device local background worker.
- **Badge (`chrome.action.setBadgeText`):** The tiny colored text label (`P`, `U`, `OFF`) drawn over Tempo's icon in Chrome's toolbar.
- **`Blob`:** A browser in-memory binary/text file object used by Tempo (`dashboard.js`) to export JSON backups and CSV files locally without any server.
- **Boolean:** A logical value that is strictly `true` or `false` (`settings.paused`).
- **Bounce Filtering:** Ignoring accidental `<5s` switches back to the exact same URL (`shouldCountVisit()` in `trackerCore.js`) so tab visits aren't inflated.
- **Branch (Git):** A parallel line of development (`main`, `feature/x`) allowing safe isolated edits.

### C
- **Callback:** A function handed to another function/event to be executed later when an event fires.
- **CSV (Comma-Separated Values):** Plain-text spreadsheet format exported by `serializeSitesToCsv()` following RFC-4180 quote rules.
- **Chrome DevTools Protocol (CDP):** Chrome's debugging interface used in our verification scripts (`capture_screenshots.mjs`, `render_pdfs.mjs`).
- **Chrome Extension:** Small sandboxed software installed into Google Chrome that gains explicit user-approved capabilities across browser tabs.
- **`chrome.alarms`:** Chrome MV3 scheduling API waking `serviceWorker.js` once per minute (`pulse-flush`) since `setInterval` dies when workers sleep.
- **`chrome.idle`:** Chrome API detecting whether keyboard/mouse input has been inactive for `idleTimeoutSec` (`60s` default) or the screen is locked.
- **`chrome.storage.local`:** Persistent on-device key-value JSON storage shared across Tempo's Service Worker, Dashboard, and Popup.
- **`chrome.storage.session`:** Memory-backed session storage surviving MV3 Service Worker unloads while Chrome remains open.
- **Client vs. Server:** The user-facing device/browser (`Client`) vs. a remote machine serving shared data (`Server`).
- **Closure:** A JavaScript function that remembers variables from the surrounding scope where it was created (`withLock`).
- **Commit (Git):** A permanent saved snapshot of staged code edits in Git history.
- **Conflict (Merge Conflict):** Situation where two Git branches modify the exact same lines differently and require manual resolution.
- **Content Security Policy (CSP):** Browser-enforced security policy in `manifest.json` (`connect-src 'none'`) blocking external network calls and inline scripts.
- **CSS (Cascading Style Sheets):** Styling language defining Tempo's obsidian dark surfaces, grids, typography, and responsive layout.

### D
- **Data Structure:** Organized memory layout (`Object`, `Array`, `Map`, `Set`) used to store and query data efficiently.
- **Database / DBMS:** Software managing structured persistent records. Tempo uses Chrome's local key-value storage rather than a SQL/NoSQL database server.
- **Debugging:** Diagnosing and fixing software bugs using DevTools Console, Service Worker Inspector, and unit tests.
- **Deployment:** Packaging and delivering software to end users (for Tempo: GitHub + Chrome `Load unpacked`; optional Chrome Web Store in future).
- **DOM (Document Object Model):** In-memory tree representation of an HTML page updated by `dashboard.js` and `popup.js`.
- **Domain:** The website host identifier (`github.com`, `docs.google.com`) extracted by `extractDomain()` with `www.` stripped.

### E
- **ES Modules (`import` / `export`):** Native JavaScript file-splitting standard requiring zero Webpack/Vite bundlers.
- **Event Delegation:** Attaching one listener on a parent container (`document`) instead of hundreds of listeners on individual rows.
- **Event Loop:** JavaScript's single-threaded scheduler executing synchronous code and dispatching asynchronous callbacks/Promises.
- **Exclusion List:** Domains configured in Settings (`excludedDomains`) that Tempo deliberately skips and never records.

### F
- **Favicon:** Small website logo icon. Tempo fetches cached favicons locally via Chrome's `/_favicon/` endpoint (zero external network calls).
- **Focus Score:** Percentage metric computed by `computeFocusScore()`: `round(productiveMs / (productiveMs + unproductiveMs) * 100)`, excluding Neutral time.
- **Frontend:** The visual interface users see and interact with (`dashboard.html`, `popup.html`, `styles/*.css`, `src/ui/*.js`).
- **Function / Pure Function:** A reusable block of logic. A *pure function* (like `categorizeDomain` or `computeFlushSlices`) always produces the same output for the same inputs with zero hidden side effects.

### G
- **Git / GitHub:** Local version-control CLI (`git`) vs. cloud repository hosting service (`github.com`).
- **`.gitignore`:** File listing local build artifacts (`*.zip`, `node_modules/`, `.env`) that Git must exclude from commits.

### H
- **Heuristic:** A practical rule-of-thumb classifier (e.g., treating any `.edu` domain or `docs.*` subdomain as Productive when not explicitly listed).
- **HTML5:** HyperText Markup Language structuring `dashboard.html` and `popup.html`.
- **HTTP / HTTPS:** Web protocols used to fetch websites. Tempo tracks only `http:` and `https:` pages and ignores `chrome://` or `file://`.

### I
- **IDE (Integrated Development Environment):** Code editor like VS Code providing syntax highlighting, file navigation, Git UI, and integrated terminals.
- **Idle Deduction:** Subtracting `idleTimeoutSec` (`60s`) when `chrome.idle` fires `'idle'` so waiting for inactivity isn't counted as browsing time.
- **IPC (Inter-Process Communication):** Internal browser messaging (`chrome.runtime.sendMessage`) between UI pages and the Service Worker.

### J
- **JavaScript (ES2022+):** Programming language powering all Tempo logic in Chrome and Node.js.
- **JSON (JavaScript Object Notation):** Lightweight structured text format (`{"paused": false}`) used for config, storage, and backup export/import.

### K
- **Key-Value Store:** Storage model mapping unique string keys (`day_2026-12-17`) directly to JSON document values.

### L
- **Least Privilege:** Security rule requesting only the bare minimum Chrome permissions required (no `<all_urls>` or content scripts).
- **Library vs. Framework:** Reusable utility you call vs. full architectural skeleton controlling app flow. Tempo uses zero runtime libraries/frameworks.
- **`localStorage`:** Synchronous browser key-value storage used by Tempo **only** as a preview fallback outside Chrome Extension mode.

### M
- **Manifest V3 (`manifest.json`):** Current Google Chrome extension platform replacing persistent background pages with ephemeral Service Workers.
- **`Map`:** JavaScript key-value lookup collection used inside `aggregatePeriod()` for fast domain and category accumulation.
- **Memoization:** Caching computed results during an operation (`categoryCache` inside `aggregatePeriod`) to avoid redundant lookups.
- **Midnight Splitting:** Breaking a session crossing `00:00` into separate date buckets (`day_2026-12-17` hr 23 and `day_2026-12-18` hr 0).
- **Monogram Badge:** Fallback two-letter colored square (`GI`, `RE`) shown when a site favicon isn't cached or in preview mode.
- **Mutex (`withLock`):** Mutual-exclusion promise queue serializing concurrent Chrome events so they never corrupt shared storage.

### N
- **Node.js (`node:test`):** Standalone JavaScript runtime executing Tempo's 23 unit tests directly in the terminal.
- **NoSQL vs. SQL:** Document/key-value storage (like `chrome.storage.local`) vs. relational tables queried with SQL.

### O
- **Operating System (OS):** Core system software (Windows, macOS, Linux) managing hardware resources and running Google Chrome.
- **Origin / Same-Origin Policy:** Browser security boundary preventing one website from reading data or tabs belonging to other websites.

### P
- **Pattern Rule (Wildcard):** User-defined matching rule like `*.edu` or `docs.*` handled safely by `matchesPattern()`.
- **Permissions:** Capabilities granted by the user when installing an extension (`tabs`, `storage`, `idle`, `alarms`, `favicon`, `unlimitedStorage`).
- **Polarity:** Top-level productivity classification in Tempo: `productive`, `unproductive`, or `neutral`.
- **PRNG (Pseudo-Random Number Generator):** Deterministic math generator (`createPrng(20261217)`) creating repeatable 30-day preview sample data.
- **Promise:** Placeholder object representing the future result of an asynchronous operation such as reading `chrome.storage.local`.

### R
- **Race Condition:** Bug occurring when two concurrent async operations read and overwrite the same data out of order (prevented by `withLock`).
- **README.md:** Primary Markdown documentation displayed on GitHub describing what a project does and how to run it.
- **RFC-4180:** Official CSV specification requiring fields containing commas, quotes, or newlines to be wrapped in doubled quotes.
- **Runtime Environment:** Execution host (`Chrome V8` or `Node.js`) providing language execution plus environment-specific APIs.

### S
- **Sandbox:** Security cage isolating extensions/webpages from arbitrary OS access or unauthorized network hosts.
- **Schema Validation:** Strictly checking imported JSON fields (`importAllData`) before writing to storage.
- **Service Worker (MV3):** Event-driven background script that Chrome loads on demand and unloads after ~30 seconds of inactivity.
- **Sharding:** Splitting large datasets across smaller keyed chunks (`day_YYYY-MM-DD`) instead of one massive monolithic blob.
- **Sleep-Gap Cap:** Upper bound (`max(2 * idleTimeoutSec, 180s)`) preventing overnight laptop lid-close from logging phantom hours.
- **Source Code:** Human-readable `.js`, `.html`, `.css`, and `.json` files comprising the application.
- **SPA (Single-Page Application):** Website or app (like GitHub, React apps, or Tempo's own `dashboard.html`) updating views via JS without full page reloads.
- **SVG (Scalable Vector Graphics):** Resolution-independent XML vector drawings powering all charts and icons in Tempo.

### T
- **Tabular Numerals (`tabular-nums`):** Font layout setting giving every digit equal width so columns and ticking clocks never jitter.
- **Toast:** Brief non-blocking floating status notification confirming actions (`"youtube.com → Learning & Education"`).

### U
- **Unit Test:** Automated test checking one isolated pure function (`extractDomain`, `computeFlushSlices`) without needing the full UI.
- **URL (Uniform Resource Locator):** Full web address (`https://www.github.com/user/repo?tab=1`) parsed by `new URL()` in `domain.js`.

### V
- **Variable (`const` / `let`):** Named container holding a value in memory during program execution.
- **V8 Engine:** Google's high-speed C++ JavaScript engine inside both Chrome and Node.js.
- **`viewBox`:** Coordinate canvas inside an `<svg>` allowing crisp responsive scaling across screen sizes.

### W / X / Z
- **Wildcard (`*`):** Pattern symbol matching zero or more characters (`*.edu`, `docs.*`).
- **XSS (Cross-Site Scripting):** Attack injecting executable `<script>` into rendered text; mitigated in Tempo via `escapeHtml()` + MV3 CSP.
- **ZIP Archive:** Compressed single-file package (`tempo-activity-tracker.zip`) used to share or distribute the unpacked extension folder cleanly.
