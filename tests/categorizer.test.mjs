import test from 'node:test';
import assert from 'node:assert/strict';
import { categorizeDomain, getBuiltInRulesList } from '../src/shared/categorizer.js';
import { POLARITY } from '../src/shared/constants.js';

test('built-in categorizer classifies coding, docs, learning, social, entertainment, gaming, and neutral sites', () => {
  assert.equal(categorizeDomain('github.com').polarity, POLARITY.PRODUCTIVE);
  assert.equal(categorizeDomain('github.com').categoryId, 'coding');

  assert.equal(categorizeDomain('developer.mozilla.org').polarity, POLARITY.PRODUCTIVE);
  assert.equal(categorizeDomain('developer.mozilla.org').categoryId, 'docs');

  assert.equal(categorizeDomain('coursera.org').polarity, POLARITY.PRODUCTIVE);
  assert.equal(categorizeDomain('coursera.org').categoryId, 'learning');

  assert.equal(categorizeDomain('docs.google.com').polarity, POLARITY.PRODUCTIVE);
  assert.equal(categorizeDomain('mail.google.com').polarity, POLARITY.NEUTRAL);
  assert.equal(categorizeDomain('google.com').polarity, POLARITY.NEUTRAL);

  assert.equal(categorizeDomain('youtube.com').polarity, POLARITY.UNPRODUCTIVE);
  assert.equal(categorizeDomain('reddit.com').polarity, POLARITY.UNPRODUCTIVE);
  assert.equal(categorizeDomain('chess.com').polarity, POLARITY.UNPRODUCTIVE);
  assert.equal(categorizeDomain('chess.com').categoryId, 'gaming');
});

test('subdomain fallback and heuristics work accurately', () => {
  const wiki = categorizeDomain('en.wikipedia.org');
  assert.equal(wiki.categoryId, 'search');
  assert.equal(wiki.source, 'builtin-parent');

  const edu = categorizeDomain('cs101.berkeley.edu');
  assert.equal(edu.polarity, POLARITY.PRODUCTIVE);
  assert.equal(edu.categoryId, 'learning');
  assert.equal(edu.source, 'heuristic');

  const docsSub = categorizeDomain('docs.myinternaltool.io');
  assert.equal(docsSub.polarity, POLARITY.PRODUCTIVE);
  assert.equal(docsSub.categoryId, 'docs');

  const unknown = categorizeDomain('random-site-xyz.example');
  assert.equal(unknown.polarity, POLARITY.NEUTRAL);
  assert.equal(unknown.categoryId, 'uncategorized');
});

test('custom domain overrides and wildcard pattern rules take priority over built-in rules', () => {
  const customRules = {
    domains: {
      'youtube.com': { polarity: POLARITY.PRODUCTIVE, categoryId: 'learning' }
    },
    patterns: [
      { id: 'r1', pattern: '*.research.org', polarity: POLARITY.PRODUCTIVE, categoryId: 'learning' }
    ]
  };
  const customCategories = [
    { id: 'custom_study', name: 'Exam Prep', polarity: POLARITY.PRODUCTIVE, color: '#2DD4BF' }
  ];

  // Exact custom override flips youtube.com from unproductive to productive
  const yt = categorizeDomain('youtube.com', customRules, customCategories);
  assert.equal(yt.polarity, POLARITY.PRODUCTIVE);
  assert.equal(yt.categoryId, 'learning');
  assert.equal(yt.source, 'custom-domain');

  // Pattern match
  const res = categorizeDomain('ai.research.org', customRules, customCategories);
  assert.equal(res.polarity, POLARITY.PRODUCTIVE);
  assert.equal(res.source, 'custom-pattern');

  // Custom category resolution
  customRules.domains['ankiweb.net'] = { polarity: POLARITY.PRODUCTIVE, categoryId: 'custom_study' };
  const anki = categorizeDomain('ankiweb.net', customRules, customCategories);
  assert.equal(anki.categoryName, 'Exam Prep');
  assert.equal(anki.color, '#2DD4BF');
});

test('getBuiltInRulesList returns sorted list of built-in domains', () => {
  const list = getBuiltInRulesList();
  assert.ok(list.length >= 140);
  assert.ok(list[0].domain <= list[1].domain);
});
