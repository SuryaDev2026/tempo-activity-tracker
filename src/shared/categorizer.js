/**
 * Automatic website categorization engine + custom domain/pattern override resolution.
 * Precedence:
 *   1. Exact custom domain rule (customRules.domains[domain])
 *   2. First matching custom wildcard pattern rule (customRules.patterns)
 *   3. Exact built-in domain rule
 *   4. Parent domain match in custom domain rules (if user overrode parent domain)
 *   5. Parent domain match in built-in domain rules
 *   6. Subdomain / TLD / keyword heuristics
 *   7. Fallback: Neutral / Uncategorized
 */

import { BUILT_IN_CATEGORIES, POLARITY } from './constants.js';
import { getParentDomain, matchesPattern } from './domain.js';

/**
 * Curated built-in domain categorization dictionary (160+ popular websites).
 * @type {Record<string, string>} mapping domain -> categoryId
 */
export const BUILT_IN_DOMAIN_RULES = {
  // Coding & Dev Platforms (Productive)
  'github.com': 'coding',
  'gist.github.com': 'coding',
  'gitlab.com': 'coding',
  'bitbucket.org': 'coding',
  'stackoverflow.com': 'coding',
  'stackexchange.com': 'coding',
  'serverfault.com': 'coding',
  'superuser.com': 'coding',
  'askubuntu.com': 'coding',
  'codepen.io': 'coding',
  'codesandbox.io': 'coding',
  'stackblitz.com': 'coding',
  'replit.com': 'coding',
  'jsfiddle.net': 'coding',
  'leetcode.com': 'coding',
  'hackerrank.com': 'coding',
  'codewars.com': 'coding',
  'exercism.org': 'coding',
  'codeforces.com': 'coding',
  'atcoder.jp': 'coding',
  'kaggle.com': 'coding',
  'huggingface.co': 'coding',
  'npmjs.com': 'coding',
  'pypi.org': 'coding',
  'crates.io': 'coding',
  'pkg.go.dev': 'coding',
  'hub.docker.com': 'coding',
  'vercel.com': 'coding',
  'netlify.com': 'coding',
  'render.com': 'coding',
  'railway.app': 'coding',
  'fly.io': 'coding',
  'supabase.com': 'coding',
  'firebase.google.com': 'coding',
  'console.cloud.google.com': 'coding',
  'console.aws.amazon.com': 'coding',
  'portal.azure.com': 'coding',
  'regex101.com': 'coding',
  'caniuse.com': 'coding',
  'localhost': 'coding',
  '127.0.0.1': 'coding',

  // Documentation & Technical References (Productive)
  'developer.mozilla.org': 'docs',
  'docs.python.org': 'docs',
  'react.dev': 'docs',
  'vuejs.org': 'docs',
  'angular.dev': 'docs',
  'nextjs.org': 'docs',
  'nodejs.org': 'docs',
  'typescriptlang.org': 'docs',
  'doc.rust-lang.org': 'docs',
  'go.dev': 'docs',
  'tailwindcss.com': 'docs',
  'developer.chrome.com': 'docs',
  'web.dev': 'docs',
  'devdocs.io': 'docs',
  'kubernetes.io': 'docs',
  'docs.docker.com': 'docs',
  'postgresql.org': 'docs',
  'redis.io': 'docs',
  'learn.microsoft.com': 'docs',
  'docs.aws.amazon.com': 'docs',
  'cloud.google.com': 'docs',
  'css-tricks.com': 'docs',
  'martinfowler.com': 'docs',
  'refactoring.guru': 'docs',

  // Learning & Educational Platforms (Productive)
  'coursera.org': 'learning',
  'udemy.com': 'learning',
  'edx.org': 'learning',
  'khanacademy.org': 'learning',
  'freecodecamp.org': 'learning',
  'codecademy.com': 'learning',
  'pluralsight.com': 'learning',
  'brilliant.org': 'learning',
  'duolingo.com': 'learning',
  'ocw.mit.edu': 'learning',
  'cs50.harvard.edu': 'learning',
  'stanford.edu': 'learning',
  'mit.edu': 'learning',
  'geeksforgeeks.org': 'learning',
  'w3schools.com': 'learning',
  'baeldung.com': 'learning',
  'realpython.com': 'learning',
  'javascript.info': 'learning',
  'roadmap.sh': 'learning',
  'arxiv.org': 'learning',
  'scholar.google.com': 'learning',
  'pubmed.ncbi.nlm.nih.gov': 'learning',
  'ted.com': 'learning',
  'frontendmasters.com': 'learning',
  'egghead.io': 'learning',
  'scrimba.com': 'learning',

  // Work, Productivity & AI Assistants (Productive)
  'docs.google.com': 'work',
  'sheets.google.com': 'work',
  'slides.google.com': 'work',
  'drive.google.com': 'work',
  'calendar.google.com': 'work',
  'notion.so': 'work',
  'notion.site': 'work',
  'linear.app': 'work',
  'atlassian.net': 'work',
  'trello.com': 'work',
  'asana.com': 'work',
  'monday.com': 'work',
  'clickup.com': 'work',
  'airtable.com': 'work',
  'todoist.com': 'work',
  'obsidian.md': 'work',
  'coda.io': 'work',
  'miro.com': 'work',
  'chatgpt.com': 'work',
  'claude.ai': 'work',
  'gemini.google.com': 'work',
  'perplexity.ai': 'work',
  'zoom.us': 'work',
  'meet.google.com': 'work',

  // Design & Creative Writing (Productive)
  'figma.com': 'design',
  'canva.com': 'design',
  'dribbble.com': 'design',
  'behance.net': 'design',
  'excalidraw.com': 'design',
  'grammarly.com': 'design',
  'overleaf.com': 'design',

  // Social Media (Unproductive)
  'twitter.com': 'social',
  'x.com': 'social',
  'instagram.com': 'social',
  'facebook.com': 'social',
  'fb.com': 'social',
  'reddit.com': 'social',
  'old.reddit.com': 'social',
  'tiktok.com': 'social',
  'threads.net': 'social',
  'snapchat.com': 'social',
  'pinterest.com': 'social',
  'tumblr.com': 'social',
  'bsky.app': 'social',
  'mastodon.social': 'social',
  'linkedin.com': 'social',
  'quora.com': 'social',

  // Entertainment & Video Streaming (Unproductive)
  'youtube.com': 'entertainment',
  'youtu.be': 'entertainment',
  'music.youtube.com': 'entertainment',
  'netflix.com': 'entertainment',
  'twitch.tv': 'entertainment',
  'hulu.com': 'entertainment',
  'disneyplus.com': 'entertainment',
  'primevideo.com': 'entertainment',
  'max.com': 'entertainment',
  'hotstar.com': 'entertainment',
  'jiocinema.com': 'entertainment',
  'sonyliv.com': 'entertainment',
  'spotify.com': 'entertainment',
  'open.spotify.com': 'entertainment',
  'soundcloud.com': 'entertainment',
  'vimeo.com': 'entertainment',
  'crunchyroll.com': 'entertainment',
  'imdb.com': 'entertainment',

  // Gaming (Unproductive)
  'store.steampowered.com': 'gaming',
  'steamcommunity.com': 'gaming',
  'epicgames.com': 'gaming',
  'chess.com': 'gaming',
  'lichess.org': 'gaming',
  'twitch.com': 'gaming',
  'roblox.com': 'gaming',
  'minecraft.net': 'gaming',
  'ign.com': 'gaming',
  'kotaku.com': 'gaming',
  'pcgamer.com': 'gaming',
  'itch.io': 'gaming',
  'poki.com': 'gaming',
  'miniclip.com': 'gaming',
  'monkeytype.com': 'gaming',
  'nytimes.com/games': 'gaming',

  // Shopping (Unproductive)
  'amazon.com': 'shopping',
  'amazon.in': 'shopping',
  'amazon.co.uk': 'shopping',
  'flipkart.com': 'shopping',
  'ebay.com': 'shopping',
  'etsy.com': 'shopping',
  'aliexpress.com': 'shopping',
  'walmart.com': 'shopping',
  'target.com': 'shopping',
  'bestbuy.com': 'shopping',
  'myntra.com': 'shopping',
  'ajio.com': 'shopping',

  // Time-Wasting & Memes (Unproductive)
  '9gag.com': 'distraction',
  'imgur.com': 'distraction',
  'buzzfeed.com': 'distraction',
  'boredpanda.com': 'distraction',
  'xkcd.com': 'distraction',

  // Search & Reference (Neutral)
  'google.com': 'search',
  'bing.com': 'search',
  'duckduckgo.com': 'search',
  'search.brave.com': 'search',
  'wikipedia.org': 'search',
  'wikimedia.org': 'search',
  'archive.org': 'search',
  'translate.google.com': 'search',
  'maps.google.com': 'search',

  // Email & Messaging (Neutral)
  'mail.google.com': 'communication',
  'outlook.live.com': 'communication',
  'outlook.office.com': 'communication',
  'mail.yahoo.com': 'communication',
  'proton.me': 'communication',
  'mail.proton.me': 'communication',
  'slack.com': 'communication',
  'app.slack.com': 'communication',
  'discord.com': 'communication',
  'web.whatsapp.com': 'communication',
  'web.telegram.org': 'communication',
  'teams.microsoft.com': 'communication',

  // News & Tech Reading (Neutral)
  'news.ycombinator.com': 'news',
  'medium.com': 'news',
  'dev.to': 'news',
  'hashnode.dev': 'news',
  'substack.com': 'news',
  'news.google.com': 'news',
  'bbc.com': 'news',
  'bbc.co.uk': 'news',
  'reuters.com': 'news',
  'apnews.com': 'news',
  'nytimes.com': 'news',
  'theguardian.com': 'news',
  'techcrunch.com': 'news',
  'arstechnica.com': 'news',
  'theverge.com': 'news',
  'wired.com': 'news'
};

/**
 * Returns a dictionary of all categories (built-in merged with custom categories).
 *
 * @param {Array<{ id: string, name: string, polarity: string, color: string }>} [customCategories]
 * @returns {Record<string, { id: string, name: string, polarity: string, color: string, builtIn: boolean }>}
 */
export function getAllCategories(customCategories = []) {
  const map = { ...BUILT_IN_CATEGORIES };
  if (Array.isArray(customCategories)) {
    for (const cat of customCategories) {
      if (cat && cat.id && cat.name) {
        map[cat.id] = {
          id: cat.id,
          name: cat.name,
          polarity: cat.polarity || POLARITY.NEUTRAL,
          color: cat.color || '#94A3B8',
          builtIn: false
        };
      }
    }
  }
  return map;
}

function buildCategoryResult(categoryId, overridePolarity, allCategories, source) {
  const cat = allCategories[categoryId] || BUILT_IN_CATEGORIES.uncategorized;
  const polarity = overridePolarity || cat.polarity || POLARITY.NEUTRAL;
  return {
    polarity,
    categoryId: cat.id,
    categoryName: cat.name,
    color: cat.color,
    source
  };
}

function classifyByHeuristic(domain) {
  const d = domain.toLowerCase();

  // Academic institutions & docs subdomains
  if (d.endsWith('.edu') || /\.edu\.[a-z]{2}$/.test(d) || /\.ac\.[a-z]{2}$/.test(d)) {
    return 'learning';
  }
  if (/^(docs|doc|developer|dev|api|reference|wiki|handbook|manual|learn|academy|course|courses|git|gitlab|code)\./.test(d)) {
    return d.startsWith('learn.') || d.startsWith('academy.') || d.startsWith('course') ? 'learning' : 'docs';
  }
  if (/(tutorial|academy|university|bootcamp|coding|programming|coursera|study)/.test(d)) {
    return 'learning';
  }
  if (/(game|games|gaming|esports|casino|slots|poker|arcade)/.test(d)) {
    return 'gaming';
  }
  if (/(meme|memes|anime|manga|stream|movies|series|gossip|celebrity)/.test(d)) {
    return 'entertainment';
  }
  if (/(shop|store|mart|deals|checkout|cart)\./.test(d)) {
    return 'shopping';
  }
  if (/^(mail|webmail|chat|calendar|meet)\./.test(d)) {
    return 'communication';
  }
  return null;
}

/**
 * Classifies a domain into Polarity (productive | unproductive | neutral) and Category.
 *
 * @param {string} domain
 * @param {{ domains?: Record<string, { polarity?: string, categoryId?: string }>, patterns?: Array<{ id?: string, pattern: string, polarity?: string, categoryId?: string }> }} [customRules]
 * @param {Array} [customCategories]
 * @returns {{ polarity: string, categoryId: string, categoryName: string, color: string, source: string }}
 */
export function categorizeDomain(domain, customRules = {}, customCategories = []) {
  const allCategories = getAllCategories(customCategories);
  if (!domain || typeof domain !== 'string') {
    return buildCategoryResult('uncategorized', POLARITY.NEUTRAL, allCategories, 'default');
  }

  const clean = domain.toLowerCase().replace(/^www\./, '');
  const domainOverrides = customRules?.domains || {};
  const patternRules = Array.isArray(customRules?.patterns) ? customRules.patterns : [];

  // 1. Exact custom domain rule
  if (domainOverrides[clean]) {
    const rule = domainOverrides[clean];
    const fallbackCat = rule.polarity === POLARITY.PRODUCTIVE
      ? 'work'
      : rule.polarity === POLARITY.UNPRODUCTIVE
        ? 'distraction'
        : 'uncategorized';
    return buildCategoryResult(rule.categoryId || fallbackCat, rule.polarity, allCategories, 'custom-domain');
  }

  // 2. Wildcard / pattern custom rules (in order)
  for (const rule of patternRules) {
    if (rule && rule.pattern && matchesPattern(clean, rule.pattern)) {
      const fallbackCat = rule.polarity === POLARITY.PRODUCTIVE
        ? 'work'
        : rule.polarity === POLARITY.UNPRODUCTIVE
          ? 'distraction'
          : 'uncategorized';
      return buildCategoryResult(rule.categoryId || fallbackCat, rule.polarity, allCategories, 'custom-pattern');
    }
  }

  // 3. Exact built-in rule
  if (BUILT_IN_DOMAIN_RULES[clean]) {
    return buildCategoryResult(BUILT_IN_DOMAIN_RULES[clean], null, allCategories, 'builtin');
  }

  // 4. Parent domain in custom domain rules (e.g. user overrode "reddit.com" -> applies to "old.reddit.com")
  const parent = getParentDomain(clean);
  if (parent && domainOverrides[parent]) {
    const rule = domainOverrides[parent];
    const fallbackCat = rule.polarity === POLARITY.PRODUCTIVE
      ? 'work'
      : rule.polarity === POLARITY.UNPRODUCTIVE
        ? 'distraction'
        : 'uncategorized';
    return buildCategoryResult(rule.categoryId || fallbackCat, rule.polarity, allCategories, 'custom-parent');
  }

  // 5. Parent domain in built-in rules (e.g. "en.wikipedia.org" -> "wikipedia.org")
  if (parent && BUILT_IN_DOMAIN_RULES[parent]) {
    return buildCategoryResult(BUILT_IN_DOMAIN_RULES[parent], null, allCategories, 'builtin-parent');
  }

  // 6. Heuristic classification
  const heuristicCatId = classifyByHeuristic(clean);
  if (heuristicCatId) {
    return buildCategoryResult(heuristicCatId, null, allCategories, 'heuristic');
  }

  // 7. Default fallback
  return buildCategoryResult('uncategorized', POLARITY.NEUTRAL, allCategories, 'default');
}

/**
 * Returns the full built-in rule dictionary as a sorted array for the Categories & Rules UI.
 *
 * @param {Array} [customCategories]
 * @returns {Array<{ domain: string, categoryId: string, categoryName: string, polarity: string, color: string }>}
 */
export function getBuiltInRulesList(customCategories = []) {
  const allCategories = getAllCategories(customCategories);
  return Object.entries(BUILT_IN_DOMAIN_RULES)
    .map(([domain, categoryId]) => {
      const cat = allCategories[categoryId] || BUILT_IN_CATEGORIES.uncategorized;
      return {
        domain,
        categoryId: cat.id,
        categoryName: cat.name,
        polarity: cat.polarity,
        color: cat.color
      };
    })
    .sort((a, b) => a.domain.localeCompare(b.domain));
}
