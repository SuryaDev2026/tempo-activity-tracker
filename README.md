# Tempo — Personal Website Activity & Productivity Tracker

A 100% local, privacy-first Google Chrome Extension (Manifest V3) and modern dark-theme Productivity Analytics Dashboard.

## Install in Google Chrome (Personal Use)

1. Download or copy the `tempo-activity-tracker` folder (or unzip `tempo-activity-tracker.zip`).
2. Open Chrome and go to `chrome://extensions/`.
3. Enable **Developer mode** using the toggle in the top-right corner.
4. Click **Load unpacked** and select the `tempo-activity-tracker` directory.
5. Pin **Tempo** to your Chrome toolbar for instant 1-click access to the popup and full analytics dashboard.

> **Optional Demo Data:** When freshly installed in Chrome, Tempo starts recording your real browsing from zero. If you want to test charts immediately, open **Dashboard → Settings & Privacy → Load Sample Data**.

## Features

- **Automatic Background Tracking:** Records website visits and active browsing time across focused Chrome tabs, pausing automatically when you switch away from Chrome or go idle (default 60s), and splitting sessions cleanly across midnight boundaries.
- **Automatic Categorization:** Classifies 160+ domains and heuristics into Productive (Coding & Dev, Documentation, Learning & Education, Work & Productivity, Design & Writing), Unproductive (Social Media, Entertainment & Video, Gaming, Shopping, Time-Wasting), and Neutral (Search, Email & Messaging, News).
- **Daily Dashboard:** Total browsing time, productive/unproductive progress against daily goals, Focus Score donut, 24-hour stacked timeline, Top Websites by Time, and Most Visited Websites.
- **Website Analytics & Site Detail Drawer:** Ranked, searchable, sortable table with inline category switching, CSV export, and a slide-over drawer showing each domain's 14-day sparkline, peak hour, and exclusion toggle.
- **Visual Reports:** 7, 14, and 30-day interactive stacked trends, optional Focus Score line overlay, Mon–Sun Day-of-Week average habits, and category breakdown bars.
- **Activity History:** Inspect activity by **Day**, **Week**, or **Month** (including a monthly productivity calendar strip).
- **Custom Categories & Rules:** Override any website inline or create wildcard rules (`*.edu`, `*.reddit.com`, `docs.*`) and custom categories — all historical reports recalculate immediately.

## Privacy & Permissions

- **Zero External Network Calls:** Enforced structurally by Manifest V3 CSP (`connect-src 'none'`). All data stays exclusively on your device in `chrome.storage.local`.
- **Minimal Permissions:**
  - `tabs` — reads the active tab's domain and title when focused.
  - `storage` & `unlimitedStorage` — persists daily summaries and rules locally on your device.
  - `idle` — stops counting active time when you step away or lock your screen.
  - `alarms` — flushes active time every minute so long sessions are never lost if the MV3 service worker sleeps.
  - `favicon` — loads cached browser icons locally via `chrome://_favicon/` without external network lookups.

## Keyboard Shortcuts (Dashboard)

- `/` — Focus search bar in Website Analytics or Categories directory
- `Esc` — Close Site Detail Drawer or confirmation modal
