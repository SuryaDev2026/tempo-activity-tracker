# Tempo — Personal Website Activity & Productivity Tracker

> **100% local, privacy-first Google Chrome Extension (Manifest V3) & dark-theme Productivity Analytics Dashboard.**  
> Zero cloud servers. Zero telemetry. Zero external runtime dependencies.

![Tempo Daily Dashboard](docs/screenshots/01_daily_dashboard.png)

---

## Why Tempo?

Standard websites cannot monitor your browsing activity across other browser tabs due to Chrome's **Same-Origin Policy**. Tempo runs natively inside Google Chrome as an event-driven **Manifest V3 Extension**, tracking active tab duration and visit frequency automatically in the background while keeping **100% of your browsing history strictly on your own device** (`chrome.storage.local` + CSP `connect-src 'none'`).

---

## Core Features

- **Automatic Background Activity Tracking (`src/background/serviceWorker.js`):**
  - Records every `http:` / `https:` website domain, visit count, active duration, and latest page title automatically—no manual timers needed.
  - Survives Chrome MV3 ~30s service-worker sleep via `chrome.storage.session` and a 1-minute `chrome.alarms` pulse, serialized through an async promise mutex (`withLock`).
  - Deducts idle waiting time on `chrome.idle` / lock events (`60s` default), pauses when Chrome loses window focus, caps overnight sleep/hibernate ticks (`180s` guard), ignores `<5s` accidental tab bounces, and splits intervals across hour and midnight boundaries.
- **Automatic & Custom Categorization (`src/shared/categorizer.js`):**
  - Classifies **160+ built-in domains** plus `.edu`, `docs.*`, and keyword heuristics into **Productive** (*Coding & Dev, Documentation, Learning & Education, Work & Productivity, Design & Writing*), **Unproductive** (*Social Media, Entertainment & Video, Gaming, Shopping, Time-Wasting*), and **Neutral** (*Search, Email & Messaging, News*).
  - Supports 1-click inline reclassification, wildcard pattern rules (`*.edu`, `*.reddit.com`, `docs.*`), and custom colored categories—instantly recalculating all historical metrics and charts.
- **6-View Dark Analytics Dashboard (`dashboard.html`):**
  1. **Daily Dashboard:** 4 summary KPI cards (Total Time, Productive vs. Goal, Unproductive vs. Limit, Total Visits & Focus Score), 24h stacked hourly bar chart, interactive Focus Donut, Top Websites by Time, and Most Visited Websites.
  2. **Website Analytics:** Ranked, searchable (`/`), filterable, sortable table across Today / 7 Days / 30 Days / All Time, RFC-4180 CSV export, and Slide-Over **Site Detail Drawer** (14-day sparkline, peak hour, tracking exclusion switch).
  3. **Visual Reports:** 7/14/30-day productive vs. unproductive habit trends, optional **Focus %** trendline overlay, Mon–Sun Day-of-Week averages, and Category Breakdown bars.
  4. **Activity History:** Inspect logs by **Day** (with date picker), **Week**, or **Month** (with interactive Monthly Productivity Calendar drill-down).
  5. **Categories & Rules:** Manage custom domain overrides, wildcard patterns, custom categories, and browse the built-in 160+ domain directory.
  6. **Settings & Privacy:** Live local storage footprint stats, idle timeout, daily goals, excluded domains, JSON backup export/import, sample data loader, and data wipe controls.
- **384px Toolbar Popup (`popup.html`):** Instant live session clock, 1-click active-site reclassification, Pause/Resume toggle, Focus Score ring, and Top 5 websites today.

---

## System Architecture

```mermaid
flowchart LR
  Tabs["Chrome Tabs & Windows"] -->|"tabs / idle / alarms"| SW["MV3 Service Worker (withLock)"]
  SW -->|"Session State"| Sess["chrome.storage.session"]
  SW -->|"day_YYYY-MM-DD Shards"| Local["chrome.storage.local"]
  Local -->|"Read Logs & Rules"| Core["Shared Pure Modules (src/shared/*)"]
  Core -->|"Render SVG & Tables"| Dash["Full Dashboard (dashboard.html)"]
  Core -->|"Render Quick View"| Pop["Toolbar Popup (popup.html)"]
  Dash -.->|"FLUSH_NOW / SET_PAUSED"| SW
  Pop -.->|"FLUSH_NOW / SET_PAUSED"| SW
```

---

## Quick Installation in Google Chrome (Personal Use)

1. Clone this repository or click **Code → Download ZIP** and extract it:
   ```bash
   git clone https://github.com/SuryaDev2026/tempo-activity-tracker.git
   ```
2. Open Chrome and go to `chrome://extensions/`.
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the extracted `tempo-activity-tracker` folder (containing `manifest.json`).
5. Click the Chrome toolbar **Extensions puzzle icon** and **pin Tempo**.

*(Optional: To preview the UI with 30 days of sample browsing data on a fresh Chrome install, open **Dashboard → Settings & Privacy → Load Sample Data**, or open `dashboard.html` directly over a local static server.)*

---

## Running Automated Unit Tests

Tempo's pure tracking, parsing, time-splitting, categorization, and analytics logic is verified by **23 unit tests** using Node.js built-in `node:test` (zero `npm install` needed):

```bash
node --test tests/*.test.mjs
```

---

## Privacy & Security Guarantees

- **Zero External Network Calls:** Enforced at the browser engine level by `manifest.json` CSP (`connect-src 'none'`).
- **Least-Privilege Permissions:** Uses only `tabs`, `storage`, `idle`, `alarms`, `favicon`, and `unlimitedStorage`—**zero `<all_urls>`** host permissions and **zero content scripts** injected into websites.
- **XSS Protection:** Zero inline `<script>` tags or `on*=` attributes; untrusted webpage titles and domain strings are sanitized with `escapeHtml()`.

---

## Project Structure

```text
tempo-activity-tracker/
├── manifest.json                 # MV3 extension manifest, permissions & strict CSP
├── dashboard.html                # Full 6-view analytics web app shell
├── popup.html                    # 384px Chrome toolbar popup shell
├── README.md
├── icons/                        # 16px, 32px, 48px, 128px extension icons
├── styles/                       # Obsidian dark design tokens & responsive CSS
│   ├── tokens.css
│   ├── base.css
│   ├── dashboard.css
│   └── popup.css
├── src/
│   ├── background/
│   │   ├── trackerCore.js        # Pure flush slicing, sleep cap & bounce logic
│   │   └── serviceWorker.js      # Synchronous MV3 listeners & withLock mutex
│   ├── shared/
│   │   ├── constants.js          # Storage keys, category definitions, defaults
│   │   ├── domain.js             # URL parsing, wildcards, exclusions, escapeHtml
│   │   ├── time.js               # Local calendar math & midnight splitting
│   │   ├── categorizer.js        # 160+ domain map, heuristics & custom rules
│   │   ├── storage.js            # Dual chrome.storage.local / localStorage adapter
│   │   ├── analytics.js          # Period aggregation, Focus Score, insights, CSV
│   │   ├── sampleData.js         # Deterministic 30-day preview generator
│   │   └── icons.js              # SVG UI icons & local _favicon/monogram fallback
│   └── ui/
│       ├── charts.js             # Custom interactive SVG charts & clamped tooltips
│       ├── dashboard.js          # 6-view dashboard controller & drawer
│       └── popup.js              # Toolbar popup controller & live timer
├── tests/                        # 23 Node.js unit tests across 5 test files
└── docs/                         # Textbook PDFs, standalone guides & screenshots
    ├── pdf/                      # 4-volume zero-to-100 PDF documentation
    ├── GITHUB_UPLOAD_TUTORIAL.md
    ├── PROJECT_CHEAT_SHEET.md
    ├── INTERVIEW_PREP_GUIDE.md
    ├── GLOSSARY.md
    └── screenshots/
```

---

## Keyboard Shortcuts (Dashboard)

- `/` — Focus search bar in **Website Analytics** or **Categories & Rules**
- `Esc` — Close Site Detail Drawer, confirmation modal, or mobile navigation drawer

---

## Complete Learning & Documentation Suite (`docs/`)

- **4-Volume Technical Textbook PDFs:** `docs/pdf/`
- **Git & GitHub Upload Guide:** [docs/GITHUB_UPLOAD_TUTORIAL.md](docs/GITHUB_UPLOAD_TUTORIAL.md)
- **Project Cheat Sheet:** [docs/PROJECT_CHEAT_SHEET.md](docs/PROJECT_CHEAT_SHEET.md)
- **150-Question Interview Prep Guide:** [docs/INTERVIEW_PREP_GUIDE.md](docs/INTERVIEW_PREP_GUIDE.md)
- **A–Z Technical Glossary:** [docs/GLOSSARY.md](docs/GLOSSARY.md)
