import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregatePeriod,
  computeDayOfWeekStats,
  computeDomainHistory,
  computeFocusScore,
  serializeSitesToCsv
} from '../src/shared/analytics.js';
import { POLARITY } from '../src/shared/constants.js';
import { generateSampleDataset } from '../src/shared/sampleData.js';

test('aggregatePeriod computes totals, Focus Score, hourly buckets, and updates dynamically on reclassification', () => {
  const daysMap = {
    '2026-12-17': {
      date: '2026-12-17',
      domains: {
        'github.com': {
          timeMs: 3600_000,
          visits: 6,
          lastVisited: 1765967000000,
          lastTitle: 'Repo',
          hourlyMs: { '10': 3600_000 }
        },
        'youtube.com': {
          timeMs: 1200_000,
          visits: 3,
          lastVisited: 1765968000000,
          lastTitle: 'Video',
          hourlyMs: { '10': 1200_000 }
        },
        'google.com': {
          timeMs: 600_000,
          visits: 5,
          lastVisited: 1765969000000,
          lastTitle: 'Search',
          hourlyMs: { '10': 600_000 }
        }
      }
    }
  };

  // Default rules: github=productive (60m), youtube=unproductive (20m), google=neutral (10m)
  // Focus Score = 60 / (60 + 20) = 75%
  const before = aggregatePeriod(daysMap, ['2026-12-17']);
  assert.equal(before.totalMs, 5400_000);
  assert.equal(before.productiveMs, 3600_000);
  assert.equal(before.unproductiveMs, 1200_000);
  assert.equal(before.neutralMs, 600_000);
  assert.equal(before.focusScore, 75);
  assert.equal(before.totalVisits, 14);
  assert.equal(before.hourlySeries[10].productiveMs, 3600_000);
  assert.equal(before.hourlySeries[10].unproductiveMs, 1200_000);

  // Reclassify youtube.com -> Productive (e.g. educational lectures)
  const customRules = {
    domains: {
      'youtube.com': { polarity: POLARITY.PRODUCTIVE, categoryId: 'learning' }
    },
    patterns: []
  };
  const after = aggregatePeriod(daysMap, ['2026-12-17'], customRules);
  assert.equal(after.productiveMs, 4800_000);
  assert.equal(after.unproductiveMs, 0);
  assert.equal(after.focusScore, 100);
  assert.equal(after.hourlySeries[10].productiveMs, 4800_000);
  assert.equal(after.hourlySeries[10].unproductiveMs, 0);
});

test('computeFocusScore returns null when neither productive nor unproductive time exists', () => {
  assert.equal(computeFocusScore(0, 0), null);
  assert.equal(computeFocusScore(1000, 0), 100);
  assert.equal(computeFocusScore(0, 1000), 0);
});

test('sampleData + dayOfWeekStats + domainHistory + CSV export work end to end', () => {
  const sample = generateSampleDataset(new Date(2026, 11, 17, 15, 0, 0));
  assert.equal(sample.dayIndex.length, 30);

  const agg = aggregatePeriod(sample.days, sample.dayIndex, sample.customRules, sample.customCategories);
  assert.ok(agg.totalMs > 0);
  assert.ok(agg.sites.length >= 20);
  assert.ok(agg.focusScore >= 30 && agg.focusScore <= 95);

  const dow = computeDayOfWeekStats(agg.dailySeries);
  assert.equal(dow.days.length, 7);
  assert.ok(dow.mostFocusedDay !== null);

  const ghHistory = computeDomainHistory('github.com', sample.days, sample.dayIndex);
  assert.ok(ghHistory.totalMs > 0);
  assert.equal(ghHistory.daily.length, 30);

  const csv = serializeSitesToCsv([
    {
      domain: 'example.com',
      category: { polarity: 'productive', categoryName: 'Work, "Tech"' },
      timeMs: 120_000,
      visits: 2,
      avgSessionMs: 60_000,
      sharePct: 50,
      lastVisited: 1765967000000
    }
  ]);
  assert.ok(csv.includes('"Work, ""Tech"""'));
});
