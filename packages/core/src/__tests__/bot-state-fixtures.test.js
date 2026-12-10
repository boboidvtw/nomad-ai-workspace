const { describe, it } = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');
const { buildStateSnapshotScript, detectBlocked } = require('../../index');

/**
 * Runs the real page-side snapshot script in a jsdom page and decides on its result, the way
 * Studio does with executeJavaScript() and detectBlocked().
 * @param {string} platform
 * @param {string} url
 * @param {string} body
 */
function check(platform, url, body) {
  const dom = new JSDOM(`<!doctype html><body>${body}</body>`, {
    url,
    runScripts: 'outside-only',
  });
  // jsdom has no layout and so no innerText; for these flat fixtures it equals textContent.
  Object.defineProperty(dom.window.HTMLElement.prototype, 'innerText', {
    get() {
      return this.textContent;
    },
  });
  const snapshot = JSON.parse(JSON.stringify(dom.window.eval(buildStateSnapshotScript(platform))));
  return detectBlocked(platform, snapshot);
}

const alert = (/** @type {string} */ text) => `<div role="alert"><span>${text}</span></div>`;
const dialog = (/** @type {string} */ text) =>
  `<div role="dialog"><h2>Notice</h2><p>${text}</p></div>`;
const reply = (/** @type {string} */ text) =>
  `<main><article><div class="markdown"><p>${text}</p></div></article></main>`;

/** @type {Array<[platform: string, url: string, body: string, ruleId: string]>} */
const BLOCKED_PAGES = [
  [
    'claude',
    'https://claude.ai/chat/1',
    alert("You've reached your usage limit. Your limit resets at 5:00 PM."),
    'usage-limit',
  ],
  [
    'claude',
    'https://claude.ai/chat/1',
    alert('Too many requests. Please wait a moment.'),
    'rate-limit',
  ],
  [
    'chatgpt',
    'https://chatgpt.com/c/1',
    dialog("You've hit the current usage cap for this model."),
    'usage-limit',
  ],
  [
    'chatgpt',
    'https://chatgpt.com/c/1',
    alert('Too many requests in 1 hour. Try again later.'),
    'rate-limit',
  ],
  [
    'gemini',
    'https://gemini.google.com/app/1',
    dialog("You've reached your limit for this model. Try again tomorrow."),
    'usage-limit',
  ],
  [
    'grok',
    'https://grok.com/c/1',
    alert('Rate limit reached. Please try again later.'),
    'rate-limit',
  ],
  [
    'copilot',
    'https://m365.cloud.microsoft/chat',
    dialog("You've reached your daily limit. Come back tomorrow."),
    'usage-limit',
  ],
  [
    'copilot',
    'https://m365.cloud.microsoft/chat',
    alert('Too many requests. Try again later.'),
    'rate-limit',
  ],
  [
    'perplexity',
    'https://www.perplexity.ai/search/1',
    dialog("You've reached your daily limit of Pro searches."),
    'usage-limit',
  ],
  ['perplexity', 'https://www.perplexity.ai/search/1', alert('Too many requests'), 'rate-limit'],
];

describe('Bots - usage-limit and rate-limit notices on page fixtures', () => {
  for (const [platform, url, body, ruleId] of BLOCKED_PAGES) {
    it(`${platform}: a ${ruleId} notice marks the bot blocked`, () => {
      const verdict = check(platform, url, `${reply('Earlier answer')}${body}`);
      assert.strictEqual(verdict.blocked, true);
      assert.strictEqual(/** @type {{ ruleId: string }} */ (verdict).ruleId, ruleId);
    });
  }

  for (const platform of ['claude', 'chatgpt', 'gemini', 'grok', 'copilot', 'perplexity']) {
    it(`${platform}: a reply that talks about rate limits is not a notice`, () => {
      const verdict = check(
        platform,
        BLOCKED_PAGES.find(([p]) => p === platform)?.[1] || 'https://example.com/',
        reply(
          'Too many requests hit the rate limit, so you reached your usage limit and the daily limit.',
        ),
      );
      assert.deepStrictEqual(verdict, { blocked: false });
    });
  }

  it('copilot: the Microsoft sign-in page marks the bot signed out', () => {
    const verdict = check(
      'copilot',
      'https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id=x',
      '<form><input type="email"></form>',
    );
    assert.strictEqual(/** @type {{ ruleId: string }} */ (verdict).ruleId, 'signed-out');
  });
});
