import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  extractDomain,
  getDomainBadgeColor,
  getDomainMonogram,
  getParentDomain,
  isDomainExcluded,
  matchesPattern,
  normalizeDomainInput
} from '../src/shared/domain.js';

test('extractDomain parses http/https and strips leading www while keeping meaningful subdomains', () => {
  assert.equal(extractDomain('https://www.github.com/openai/openai-node'), 'github.com');
  assert.equal(extractDomain('http://docs.google.com/document/d/123'), 'docs.google.com');
  assert.equal(extractDomain('https://mail.google.com/mail/u/0/#inbox'), 'mail.google.com');
  assert.equal(extractDomain('https://developer.mozilla.org/en-US/docs/Web'), 'developer.mozilla.org');
  assert.equal(extractDomain('https://WWW.StackOverflow.com/questions/1'), 'stackoverflow.com');
});

test('extractDomain ignores browser-internal, local file, and invalid URLs', () => {
  assert.equal(extractDomain('chrome://extensions/'), null);
  assert.equal(extractDomain('chrome-extension://abcdef/dashboard.html'), null);
  assert.equal(extractDomain('edge://settings'), null);
  assert.equal(extractDomain('about:blank'), null);
  assert.equal(extractDomain('devtools://devtools/bundled/inspector.html'), null);
  assert.equal(extractDomain('file:///Users/me/notes.html'), null);
  assert.equal(extractDomain('view-source:https://example.com'), null);
  assert.equal(extractDomain(''), null);
  assert.equal(extractDomain(null), null);
});

test('getParentDomain resolves registrable domain across single and two-part TLDs', () => {
  assert.equal(getParentDomain('en.wikipedia.org'), 'wikipedia.org');
  assert.equal(getParentDomain('old.reddit.com'), 'reddit.com');
  assert.equal(getParentDomain('github.com'), null);
  assert.equal(getParentDomain('news.bbc.co.uk'), 'bbc.co.uk');
  assert.equal(getParentDomain('bbc.co.uk'), null);
  assert.equal(getParentDomain('cs.iitb.ac.in'), 'iitb.ac.in');
  assert.equal(getParentDomain('localhost'), null);
});

test('matchesPattern handles exact, leading wildcard, trailing wildcard, and safely escapes regex chars', () => {
  assert.equal(matchesPattern('mit.edu', '*.edu'), true);
  assert.equal(matchesPattern('cs.stanford.edu', '*.edu'), true);
  assert.equal(matchesPattern('old.reddit.com', '*.reddit.com'), true);
  assert.equal(matchesPattern('reddit.com', '*.reddit.com'), true);
  assert.equal(matchesPattern('docs.python.org', 'docs.*'), true);
  assert.equal(matchesPattern('my-docs.io', 'docs.*'), false);
  // Regex injection characters like '.' or '+' must be literal
  assert.equal(matchesPattern('githubXcom', 'github.com'), false);
  assert.equal(matchesPattern('github.com', 'github.com'), true);
});

test('isDomainExcluded matches exact domains, subdomains, and wildcard patterns', () => {
  const excluded = ['localhost', 'internal.company.com', '*.bank.com'];
  assert.equal(isDomainExcluded('localhost', excluded), true);
  assert.equal(isDomainExcluded('sub.internal.company.com', excluded), true);
  assert.equal(isDomainExcluded('portal.bank.com', excluded), true);
  assert.equal(isDomainExcluded('github.com', excluded), false);
});

test('normalizeDomainInput cleans pasted URLs cleanly', () => {
  assert.equal(normalizeDomainInput('https://www.Reddit.com/r/programming/'), 'reddit.com');
  assert.equal(normalizeDomainInput('  *.EDU  '), '*.edu');
  assert.equal(normalizeDomainInput('localhost:3000/app'), 'localhost');
});

test('badge colors avoid purple hues and escapeHtml protects against XSS', () => {
  for (const dom of ['github.com', 'youtube.com', 'reddit.com', 'figma.com', 'notion.so', 'x.com']) {
    const { bg } = getDomainBadgeColor(dom);
    const match = bg.match(/hsla\((\d+),/);
    assert.ok(match);
    const hue = Number(match[1]);
    assert.ok(hue < 255 || hue >= 305, `Expected non-purple hue for ${dom}, got ${hue}`);
  }
  assert.equal(getDomainMonogram('github.com'), 'GI');
  assert.equal(escapeHtml('<script>"alert"</script>'), '&lt;script&gt;&quot;alert&quot;&lt;/script&gt;');
});
