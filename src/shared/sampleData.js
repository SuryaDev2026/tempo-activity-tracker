/**
 * Deterministic 30-day realistic browsing dataset generator for preview & demo mode.
 * Never transmits anything; runs purely in-memory / local storage.
 */

import { toDateKey } from './time.js';

function createPrng(seed = 20261217) {
  let state = seed >>> 0;
  return function next() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const SAMPLE_SITES = [
  // Productive
  {
    domain: 'github.com',
    weightWeekday: 1.55,
    weightWeekend: 0.55,
    avgMin: 56,
    avgVisits: 14,
    peakHours: [9, 10, 11, 14, 15, 16, 20],
    titles: ['Pull Requests · tempo-tracker', 'Issues · workspace-core', 'Commits · main']
  },
  {
    domain: 'developer.mozilla.org',
    weightWeekday: 1.25,
    weightWeekend: 0.4,
    avgMin: 28,
    avgVisits: 9,
    peakHours: [10, 11, 14, 15, 16],
    titles: ['Window.localStorage - Web APIs | MDN', 'SVG: Scalable Vector Graphics | MDN']
  },
  {
    domain: 'stackoverflow.com',
    weightWeekday: 1.2,
    weightWeekend: 0.35,
    avgMin: 22,
    avgVisits: 11,
    peakHours: [10, 11, 13, 15, 17],
    titles: ['javascript - Chrome MV3 service worker storage persistence', 'css - Tabular numerals alignment']
  },
  {
    domain: 'react.dev',
    weightWeekday: 1.1,
    weightWeekend: 0.45,
    avgMin: 24,
    avgVisits: 5,
    peakHours: [9, 11, 15, 19],
    titles: ['Synchronizing with Effects – React', 'Reference Overview – React']
  },
  {
    domain: 'coursera.org',
    weightWeekday: 0.9,
    weightWeekend: 1.1,
    avgMin: 34,
    avgVisits: 4,
    peakHours: [19, 20, 21, 10],
    titles: ['Distributed Systems Lecture 4 · Coursera', 'Algorithms Part II · Week 3']
  },
  {
    domain: 'docs.google.com',
    weightWeekday: 1.35,
    weightWeekend: 0.25,
    avgMin: 30,
    avgVisits: 7,
    peakHours: [9, 10, 13, 14, 16],
    titles: ['Q4 Engineering Architecture Spec - Google Docs', 'Weekly Notes - Google Docs']
  },
  {
    domain: 'notion.so',
    weightWeekday: 1.15,
    weightWeekend: 0.4,
    avgMin: 20,
    avgVisits: 8,
    peakHours: [9, 12, 16, 18],
    titles: ['Sprint Roadmap · Workspace', 'Personal Reading Tracker']
  },
  {
    domain: 'chatgpt.com',
    weightWeekday: 1.2,
    weightWeekend: 0.7,
    avgMin: 25,
    avgVisits: 9,
    peakHours: [10, 14, 15, 20],
    titles: ['Data Schema Review · ChatGPT', 'SQL Query Optimization']
  },
  {
    domain: 'figma.com',
    weightWeekday: 1.0,
    weightWeekend: 0.3,
    avgMin: 26,
    avgVisits: 4,
    peakHours: [11, 13, 14, 16],
    titles: ['Analytics Dashboard v3 – Figma', 'Design System Tokens']
  },
  {
    domain: 'leetcode.com',
    weightWeekday: 0.75,
    weightWeekend: 1.0,
    avgMin: 28,
    avgVisits: 3,
    peakHours: [8, 19, 20, 21],
    titles: ['Longest Increasing Subsequence - LeetCode', 'Daily Challenge']
  },
  {
    domain: 'freecodecamp.org',
    weightWeekday: 0.65,
    weightWeekend: 0.9,
    avgMin: 22,
    avgVisits: 3,
    peakHours: [18, 20, 21],
    titles: ['Data Visualization Certification · freeCodeCamp']
  },
  {
    domain: 'linear.app',
    weightWeekday: 1.1,
    weightWeekend: 0.1,
    avgMin: 14,
    avgVisits: 7,
    peakHours: [9, 12, 17],
    titles: ['Active Sprint · TEMPO-42', 'Backlog Triage']
  },
  {
    domain: 'docs.python.org',
    weightWeekday: 0.8,
    weightWeekend: 0.35,
    avgMin: 16,
    avgVisits: 4,
    peakHours: [11, 15, 17],
    titles: ['pathlib — Object-oriented filesystem paths — Python 3.12']
  },

  // Unproductive
  {
    domain: 'youtube.com',
    weightWeekday: 0.95,
    weightWeekend: 1.65,
    avgMin: 34,
    avgVisits: 9,
    peakHours: [12, 18, 21, 22, 23],
    titles: ['System Design Deep Dive - YouTube', 'Mechanical Keyboard Builds - YouTube']
  },
  {
    domain: 'reddit.com',
    weightWeekday: 0.9,
    weightWeekend: 1.35,
    avgMin: 20,
    avgVisits: 10,
    peakHours: [12, 13, 18, 22],
    titles: ['r/programming · Top Today', 'r/webdev · Showoff Saturday']
  },
  {
    domain: 'x.com',
    weightWeekday: 0.85,
    weightWeekend: 1.1,
    avgMin: 14,
    avgVisits: 12,
    peakHours: [9, 12, 17, 21],
    titles: ['Home / X', 'Tech & Engineering Timeline / X']
  },
  {
    domain: 'instagram.com',
    weightWeekday: 0.55,
    weightWeekend: 1.25,
    avgMin: 12,
    avgVisits: 6,
    peakHours: [12, 20, 22],
    titles: ['Instagram']
  },
  {
    domain: 'netflix.com',
    weightWeekday: 0.4,
    weightWeekend: 1.4,
    avgMin: 40,
    avgVisits: 2,
    peakHours: [21, 22, 23],
    titles: ['Browse — Netflix']
  },
  {
    domain: 'twitch.tv',
    weightWeekday: 0.45,
    weightWeekend: 1.2,
    avgMin: 26,
    avgVisits: 3,
    peakHours: [20, 21, 22],
    titles: ['Live Coding & Dev Streams - Twitch']
  },
  {
    domain: 'chess.com',
    weightWeekday: 0.65,
    weightWeekend: 1.1,
    avgMin: 18,
    avgVisits: 4,
    peakHours: [12, 19, 22],
    titles: ['Play Blitz · Chess.com']
  },
  {
    domain: 'amazon.com',
    weightWeekday: 0.45,
    weightWeekend: 0.95,
    avgMin: 11,
    avgVisits: 3,
    peakHours: [13, 19, 21],
    titles: ['USB-C Hub & Monitor Arms · Amazon']
  },

  // Neutral
  {
    domain: 'google.com',
    weightWeekday: 1.1,
    weightWeekend: 0.8,
    avgMin: 12,
    avgVisits: 18,
    peakHours: [9, 10, 11, 14, 16, 20],
    titles: ['Google Search']
  },
  {
    domain: 'mail.google.com',
    weightWeekday: 1.25,
    weightWeekend: 0.4,
    avgMin: 16,
    avgVisits: 10,
    peakHours: [9, 12, 17],
    titles: ['Inbox (4) - Gmail']
  },
  {
    domain: 'slack.com',
    weightWeekday: 1.3,
    weightWeekend: 0.15,
    avgMin: 18,
    avgVisits: 9,
    peakHours: [9, 11, 14, 16],
    titles: ['#engineering · Workspace Slack']
  },
  {
    domain: 'news.ycombinator.com',
    weightWeekday: 0.95,
    weightWeekend: 0.85,
    avgMin: 15,
    avgVisits: 6,
    peakHours: [8, 12, 18],
    titles: ['Hacker News']
  },
  {
    domain: 'wikipedia.org',
    weightWeekday: 0.75,
    weightWeekend: 0.8,
    avgMin: 11,
    avgVisits: 4,
    peakHours: [11, 15, 20],
    titles: ['History of computing — Wikipedia']
  },
  {
    domain: 'medium.com',
    weightWeekday: 0.7,
    weightWeekend: 0.65,
    avgMin: 13,
    avgVisits: 3,
    peakHours: [13, 18, 20],
    titles: ['Building Local-First Web Apps — Medium']
  }
];

/**
 * Generates 30 days of sample daily logs ending at referenceDate.
 *
 * @param {Date} [referenceDate]
 * @returns {{ days: Record<string, { date: string, domains: Record<string, any> }>, dayIndex: string[], customRules: object, customCategories: Array }}
 */
export function generateSampleDataset(referenceDate = new Date()) {
  const rand = createPrng(20261217);
  const days = {};
  const dayIndex = [];

  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth();
  const refDay = referenceDate.getDate();

  for (let offset = 29; offset >= 0; offset -= 1) {
    const dayDate = new Date(refYear, refMonth, refDay - offset, 12, 0, 0, 0);
    const dateKey = toDateKey(dayDate);
    const weekday = dayDate.getDay(); // 0=Sun, 6=Sat
    const isWeekend = weekday === 0 || weekday === 6;
    const isToday = offset === 0;

    dayIndex.push(dateKey);
    const domains = {};

    // Today has an active partial day (say up to ~65% of normal volume so numbers feel alive & current)
    const dayScale = isToday ? 0.74 : (0.78 + rand() * 0.44);

    for (const site of SAMPLE_SITES) {
      const weight = isWeekend ? site.weightWeekend : site.weightWeekday;
      // Probability the site was visited on this day
      const visitChance = Math.min(0.96, 0.38 + weight * 0.42);
      if (rand() > visitChance && !(isToday && weight >= 1.1)) {
        continue;
      }

      const rawMin = site.avgMin * weight * dayScale * (0.55 + rand() * 0.9);
      const totalMs = Math.max(120000, Math.round(rawMin * 60) * 1000); // whole seconds >= 2m
      const visits = Math.max(1, Math.round(site.avgVisits * weight * dayScale * (0.5 + rand() * 0.85)));

      // Distribute totalMs across 2-4 of the site's peak hours
      const hourlyMs = {};
      const hoursPool = [...site.peakHours];
      const bucketCount = Math.min(hoursPool.length, 2 + Math.floor(rand() * 3));
      const chosenHours = [];
      for (let b = 0; b < bucketCount; b += 1) {
        const pickIdx = Math.floor(rand() * hoursPool.length);
        chosenHours.push(hoursPool.splice(pickIdx, 1)[0]);
      }

      let remaining = totalMs;
      const weights = chosenHours.map(() => 0.3 + rand());
      const weightSum = weights.reduce((acc, w) => acc + w, 0);

      for (let i = 0; i < chosenHours.length; i += 1) {
        const h = chosenHours[i];
        const sliceMs = i === chosenHours.length - 1
          ? remaining
          : Math.round((totalMs * weights[i]) / weightSum);
        remaining -= sliceMs;
        if (sliceMs > 0) {
          hourlyMs[String(h)] = (hourlyMs[String(h)] || 0) + sliceMs;
        }
      }

      const latestHour = Math.max(...chosenHours);
      const lastMinute = Math.floor(rand() * 55);
      const lastVisited = new Date(
        dayDate.getFullYear(),
        dayDate.getMonth(),
        dayDate.getDate(),
        latestHour,
        lastMinute,
        Math.floor(rand() * 59)
      ).getTime();

      const titleIdx = Math.floor(rand() * site.titles.length);
      domains[site.domain] = {
        timeMs: totalMs,
        visits,
        lastVisited,
        lastTitle: site.titles[titleIdx],
        hourlyMs
      };
    }

    days[dateKey] = {
      date: dateKey,
      domains
    };
  }

  return {
    days,
    dayIndex,
    customRules: {
      domains: {
        'news.ycombinator.com': { polarity: 'productive', categoryId: 'learning' }
      },
      patterns: [
        { id: 'rule_edu_sample', pattern: '*.edu', polarity: 'productive', categoryId: 'learning' }
      ]
    },
    customCategories: []
  };
}
