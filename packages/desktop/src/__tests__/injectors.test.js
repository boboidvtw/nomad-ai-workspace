const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const { PLATFORM_INJECTORS } = require('../injectors.js');

test('Injectors: Generates syntactically valid scripts for all platforms', () => {
  const platforms = ['claude', 'chatgpt', 'gemini', 'grok', 'copilot', 'perplexity'];
  const samplePrompt =
    'Hello "world"! Testing special symbols: <script>alert(1)</script> \n newline & emoji 🚀';

  for (const p of platforms) {
    const fn = PLATFORM_INJECTORS[p];
    assert.strictEqual(typeof fn, 'function', `Injector for ${p} should be a function`);

    const scriptText = fn(samplePrompt);
    assert.strictEqual(typeof scriptText, 'string');
    assert.ok(scriptText.length > 50);

    // Verify syntax using Node VM without executing browser DOM operations
    assert.doesNotThrow(() => {
      new vm.Script(scriptText);
    }, `Script for ${p} should have valid syntax`);
  }
});

test('Injectors: Formats attachments into prompt payload properly', () => {
  const { formatPromptWithAttachments } = require('../injectors.js');
  const payload = {
    text: '請分析這段代碼',
    attachments: [
      { name: 'server.py', type: 'text', language: 'python', content: 'print("hello")' },
      { name: 'architecture.png', type: 'image', mimeType: 'image/png' },
    ],
  };

  const formatted = formatPromptWithAttachments(payload.text, payload.attachments);
  assert.ok(formatted.includes('[附檔: server.py]'));
  assert.ok(formatted.includes('print("hello")'));
  assert.ok(formatted.includes('[圖片附件: architecture.png (image/png)]'));
  assert.ok(formatted.includes('請分析這段代碼'));

  // Test via injector function
  const script = PLATFORM_INJECTORS.claude(payload);
  assert.ok(script.includes('server.py'));
  assert.ok(script.includes('architecture.png'));
});

/**
 * The pages each confirming injector types into. `send` is the button the page reacts to by
 * emptying the input box, the way the real sites do once they take the prompt.
 */
const SEND_PAGES = {
  claude: {
    html: '<div class="ProseMirror" contenteditable="true"></div><button aria-label="傳送訊息">↑</button>',
    input: '.ProseMirror',
  },
  chatgpt: {
    html: '<div id="prompt-textarea" contenteditable="true"><p></p></div><button data-testid="send-button" aria-label="傳送提示">↑</button>',
    input: '#prompt-textarea',
  },
  grok: {
    // The Voyager prompt manager's save button is also type=submit and comes first.
    html:
      '<div class="gv-pm"><button type="submit" class="gv-pm-save">儲存</button></div>' +
      '<form><textarea placeholder="Ask Grok"></textarea><button type="submit" aria-label="提交">↑</button></form>',
    input: 'textarea',
  },
  perplexity: {
    html: '<textarea placeholder="Ask anything"></textarea><button aria-label="Submit">→</button>',
    input: 'textarea',
  },
};

/**
 * Runs a confirming injector in jsdom.
 * @param {keyof typeof SEND_PAGES} platform
 * @param {{ swallowClicks?: boolean }} [opts]
 */
async function runConfirmingInjector(platform, opts = {}) {
  const { JSDOM } = require('jsdom');
  const page = SEND_PAGES[platform];
  // The Voyager extension tags <body> on these sites (gv-claude-page and the like).
  const dom = new JSDOM(`<!doctype html><body class="gv-${platform}-page">${page.html}</body>`, {
    runScripts: 'outside-only',
  });
  const doc = dom.window.document;
  const input = /** @type {HTMLElement & { value?: string }} */ (doc.querySelector(page.input));
  // jsdom has no layout; Grok picks the largest visible input.
  input.getBoundingClientRect = () => /** @type {DOMRect} */ ({ width: 400, height: 40 });
  doc.querySelector('form')?.addEventListener('submit', (e) => e.preventDefault());
  /** @type {string[]} */
  const sent = [];
  const send = doc.querySelector('button:not(.gv-pm-save)');
  send?.addEventListener('click', () => {
    sent.push(String(input.value ?? input.textContent));
    if ('value' in input && input.tagName === 'TEXTAREA') input.value = '';
    else input.innerHTML = '<p></p>';
  });
  if (opts.swallowClicks) {
    dom.window.addEventListener(
      'click',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
      },
      true,
    );
  }
  const result = await dom.window.eval(PLATFORM_INJECTORS[platform]('hello'));
  return { result, sent };
}

for (const platform of /** @type {(keyof typeof SEND_PAGES)[]} */ (Object.keys(SEND_PAGES))) {
  test(`Injectors: ${platform} reports ok once the prompt leaves the input box`, async () => {
    const { result, sent } = await runConfirmingInjector(platform);
    assert.deepStrictEqual({ ok: result.ok, via: result.via }, { ok: true, via: 'button' });
    assert.deepStrictEqual(sent, ['hello']);
  });

  test(`Injectors: ${platform} fails when the send click is swallowed`, async () => {
    const { result, sent } = await runConfirmingInjector(platform, { swallowClicks: true });
    assert.strictEqual(result.ok, false);
    assert.match(result.error, /did not send the prompt/);
    assert.deepStrictEqual(sent, []);
  });
}

test('Injectors: toDeliveryResult keeps a failed injector result failed', () => {
  const { toDeliveryResult } = require('../injectors.js');
  assert.deepStrictEqual(toDeliveryResult({ ok: false, error: 'ChatGPT input not found' }), {
    ok: false,
    error: 'ChatGPT input not found',
  });
  assert.deepStrictEqual(toDeliveryResult({ ok: true, input: 'DIV' }), {
    ok: true,
    data: { ok: true, input: 'DIV' },
  });
  assert.deepStrictEqual(toDeliveryResult(undefined), { ok: true, data: undefined });
});

const GEMINI_PAGE =
  '<rich-textarea><div class="ql-editor" contenteditable="true"><p></p></div></rich-textarea>' +
  '<button aria-label="傳送訊息">↑</button>';

test('Injectors: Gemini reports ok once the prompt leaves the input box', async () => {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(`<!doctype html><body>${GEMINI_PAGE}</body>`, {
    runScripts: 'outside-only',
  });
  const doc = dom.window.document;
  const editor = /** @type {HTMLElement} */ (doc.querySelector('.ql-editor'));
  // jsdom has no layout; make the editor count as visible.
  editor.getBoundingClientRect = () => /** @type {DOMRect} */ ({ height: 20 });
  doc.querySelector('button')?.addEventListener('click', () => {
    editor.innerHTML = '<p></p>';
  });

  const result = await dom.window.eval(PLATFORM_INJECTORS.gemini('hello'));
  assert.deepStrictEqual({ ok: result.ok, via: result.via }, { ok: true, via: 'button' });
});

test('Injectors: Gemini fails when the send click is swallowed', async () => {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(`<!doctype html><body>${GEMINI_PAGE}</body>`, {
    runScripts: 'outside-only',
  });
  const doc = dom.window.document;
  const editor = /** @type {HTMLElement} */ (doc.querySelector('.ql-editor'));
  editor.getBoundingClientRect = () => /** @type {DOMRect} */ ({ height: 20 });
  // What the extension guide did: cancel every page click in the capture phase.
  dom.window.addEventListener(
    'click',
    (e) => {
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );

  const result = await dom.window.eval(PLATFORM_INJECTORS.gemini('hello'));
  assert.strictEqual(result.ok, false);
  assert.match(result.error, /did not send/);
  assert.strictEqual(editor.textContent, 'hello');
});

test('Injectors: ChatGPT types into the visible composer, not a hidden one', async () => {
  const { JSDOM } = require('jsdom');
  // The home page keeps hidden composers ahead of the one the user sees, each in its own form.
  const dom = new JSDOM(
    '<!doctype html><body>' +
      '<form id="hidden"><div class="ProseMirror" contenteditable="true"></div></form>' +
      '<form id="shown"><div class="ProseMirror" contenteditable="true"></div>' +
      '<button data-testid="send-button" aria-label="傳送提示">↑</button></form></body>',
    { runScripts: 'outside-only' },
  );
  const doc = dom.window.document;
  const shown = /** @type {HTMLElement} */ (doc.querySelector('#shown .ProseMirror'));
  const hidden = /** @type {HTMLElement} */ (doc.querySelector('#hidden .ProseMirror'));
  shown.getBoundingClientRect = () => /** @type {DOMRect} */ ({ width: 498, height: 26 });
  /** @type {string[]} */
  const sent = [];
  doc.querySelector('button')?.addEventListener('click', () => {
    sent.push(String(shown.textContent));
    shown.innerHTML = '<p></p>';
  });

  const result = await dom.window.eval(PLATFORM_INJECTORS.chatgpt('hello'));

  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(sent, ['hello']);
  assert.strictEqual(hidden.textContent, '');
});

/**
 * Builds a Copilot chat page. jsdom has no execCommand, so insertText is emulated the way
 * Lexical behaves: it replaces the editor's content, unless `ignoresInsert` is set.
 * @param {{ ignoresInsert?: boolean }} [opts]
 */
function copilotPage(opts = {}) {
  return copilotPageWith(opts);
}

/**
 * Same page, with knobs for how the send shows up: `onSend` replaces the default (a new
 * question bubble), `noSend` makes the button do nothing.
 * @param {{ ignoresInsert?: boolean, onSend?: (doc: Document, editor: HTMLElement) => void, noSend?: boolean, questions?: number }} [opts]
 */
function copilotPageWith(opts = {}) {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(
    '<!doctype html><body><div id="feed"></div>' +
      '<span id="m365-chat-editor-target-element" contenteditable="true">left over</span>' +
      '<button aria-label="傳送" type="submit">↑</button></body>',
    { runScripts: 'outside-only' },
  );
  const doc = dom.window.document;
  const editor = /** @type {HTMLElement} */ (doc.getElementById('m365-chat-editor-target-element'));
  Object.defineProperty(editor, 'innerText', { get: () => editor.textContent });
  /** @type {any} */ (doc).execCommand = (/** @type {string} */ cmd, _ui, value) => {
    if (cmd === 'insertText' && !opts.ignoresInsert) editor.textContent = String(value);
    return true;
  };
  /** @type {string[]} */
  const sent = [];
  const feed = /** @type {HTMLElement} */ (doc.getElementById('feed'));
  for (let i = 0; i < (opts.questions || 0); i++) {
    const bubble = doc.createElement('div');
    bubble.setAttribute('data-testid', 'chatQuestion');
    bubble.textContent = `old ${i}`;
    feed.appendChild(bubble);
  }
  doc.querySelector('button')?.addEventListener('click', () => {
    if (opts.noSend) return;
    sent.push(String(editor.textContent));
    if (opts.onSend) return opts.onSend(doc, editor);
    const bubble = doc.createElement('div');
    bubble.setAttribute('data-testid', 'chatQuestion');
    feed.appendChild(bubble);
  });
  return { dom, sent };
}

test('Injectors: Copilot replaces leftover text and confirms the send', async () => {
  const { dom, sent } = copilotPage();

  const result = await dom.window.eval(PLATFORM_INJECTORS.copilot('hello copilot'));

  assert.deepStrictEqual({ ok: result.ok, via: result.via }, { ok: true, via: 'button' });
  assert.deepStrictEqual(sent, ['hello copilot']);
});

test('Injectors: Copilot confirms a send in a long chat whose question count stays the same', async () => {
  // Five turns mounted: the new question pushes the oldest one out.
  const { dom, sent } = copilotPageWith({
    questions: 5,
    onSend: (doc) => {
      const feed = /** @type {HTMLElement} */ (doc.getElementById('feed'));
      feed.firstElementChild?.remove();
      const bubble = doc.createElement('div');
      bubble.setAttribute('data-testid', 'chatQuestion');
      bubble.textContent = 'hello copilot';
      feed.appendChild(bubble);
    },
  });

  const result = await dom.window.eval(PLATFORM_INJECTORS.copilot('hello copilot'));

  assert.deepStrictEqual({ ok: result.ok, via: result.via }, { ok: true, via: 'button' });
  assert.deepStrictEqual(sent, ['hello copilot']);
});

test('Injectors: Copilot confirms a send when the editor empties before the question renders', async () => {
  const { dom, sent } = copilotPageWith({
    questions: 5,
    onSend: (_doc, editor) => {
      editor.textContent = '';
    },
  });

  const result = await dom.window.eval(PLATFORM_INJECTORS.copilot('hello copilot'));

  assert.deepStrictEqual({ ok: result.ok, via: result.via }, { ok: true, via: 'button' });
  assert.deepStrictEqual(sent, ['hello copilot']);
});

test('Injectors: Copilot still reports a send that never happened', async () => {
  const { dom, sent } = copilotPageWith({ questions: 5, noSend: true });

  const result = await dom.window.eval(PLATFORM_INJECTORS.copilot('hello copilot'));

  assert.strictEqual(result.ok, false);
  assert.match(result.error, /did not send the prompt/);
  assert.deepStrictEqual(sent, []);
});

test('Injectors: Copilot refuses to send when the editor kept its old text', async () => {
  const { dom, sent } = copilotPage({ ignoresInsert: true });

  const result = await dom.window.eval(PLATFORM_INJECTORS.copilot('hello copilot'));

  assert.strictEqual(result.ok, false);
  assert.match(result.error, /did not take the prompt/);
  assert.deepStrictEqual(sent, []);
});

/**
 * Builds the current Perplexity page: a Lexical editor (#ask-input) and a 提交 button.
 * jsdom has no execCommand, so insertText is emulated the way Lexical takes it, unless
 * `ignoresInsert` is set.
 * @param {{ ignoresInsert?: boolean, rewrites?: (value: string) => string }} [opts]
 */
function perplexityPage(opts = {}) {
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(
    '<!doctype html><body><div id="ask-input" contenteditable="true" role="textbox" data-lexical-editor="true"><p><br></p></div>' +
      '<button type="button" aria-label="聽寫">mic</button><button type="button" aria-label="提交">→</button></body>',
    { runScripts: 'outside-only' },
  );
  const doc = dom.window.document;
  const editor = /** @type {HTMLElement} */ (doc.getElementById('ask-input'));
  Object.defineProperty(editor, 'innerText', { get: () => editor.textContent });
  /** @type {any} */ (doc).execCommand = (/** @type {string} */ cmd, _ui, value) => {
    if (cmd === 'insertText' && !opts.ignoresInsert) {
      editor.textContent = opts.rewrites ? opts.rewrites(String(value)) : String(value);
    }
    return true;
  };
  /** @type {string[]} */
  const sent = [];
  doc.querySelector('button[aria-label="提交"]')?.addEventListener('click', () => {
    sent.push(String(editor.textContent));
    editor.innerHTML = '<p><br></p>';
  });
  return { dom, sent };
}

test('Injectors: Perplexity sends a long prompt the editor changed by a few characters', async () => {
  const prompt = `${'一段很長的接力內容，下一步。'.repeat(40)}結論 -> 交給下一棒 -> 完成`;
  const { dom, sent } = perplexityPage({ rewrites: (value) => value.replaceAll('->', '→') });

  const result = await dom.window.eval(PLATFORM_INJECTORS.perplexity(prompt));

  assert.strictEqual(result.ok, true);
  assert.strictEqual(sent.length, 1);
});

test('Injectors: Perplexity refuses a prompt the editor cut short', async () => {
  const prompt = '一段很長的接力內容，下一步。'.repeat(40);
  const { dom, sent } = perplexityPage({ rewrites: (value) => value.slice(0, 300) });

  const result = await dom.window.eval(PLATFORM_INJECTORS.perplexity(prompt));

  assert.strictEqual(result.ok, false);
  assert.deepStrictEqual(sent, []);
});

test('Injectors: Perplexity types into its Lexical editor and clicks 提交', async () => {
  const { dom, sent } = perplexityPage();

  const result = await dom.window.eval(PLATFORM_INJECTORS.perplexity('hello perplexity'));

  assert.deepStrictEqual(
    { ok: result.ok, input: result.input, via: result.via },
    { ok: true, input: 'DIV', via: 'button' },
  );
  assert.deepStrictEqual(sent, ['hello perplexity']);
});

test('Injectors: Perplexity refuses to send when the editor did not take the prompt', async () => {
  const { dom, sent } = perplexityPage({ ignoresInsert: true });

  const result = await dom.window.eval(PLATFORM_INJECTORS.perplexity('hello perplexity'));

  assert.strictEqual(result.ok, false);
  assert.match(result.error, /did not take the prompt/);
  assert.deepStrictEqual(sent, []);
});

/**
 * jsdom has no execCommand; this one types over the current selection the way Chrome does, so
 * a script that only moves the caret to the end of old text sends the old text too.
 * @param {import('jsdom').JSDOM} dom
 */
function emulateInsertText(dom) {
  const doc = dom.window.document;
  doc.execCommand = (/** @type {string} */ cmd, _ui, /** @type {string} */ value) => {
    const sel = dom.window.getSelection();
    if (cmd !== 'insertText' || !sel || sel.rangeCount === 0) return false;
    const range = sel.getRangeAt(0);
    range.deleteContents();
    range.insertNode(doc.createTextNode(value));
    return true;
  };
}

const LEFTOVER_PAGES = {
  claude: {
    html: '<div class="ProseMirror" contenteditable="true"><p>old text</p></div><button aria-label="傳送訊息">↑</button>',
    input: '.ProseMirror',
  },
  chatgpt: {
    html: '<div id="prompt-textarea" contenteditable="true"><p>old text</p></div><button data-testid="send-button" aria-label="傳送提示">↑</button>',
    input: '#prompt-textarea',
  },
  gemini: {
    html: '<rich-textarea><div class="ql-editor" contenteditable="true"><p>old text</p></div></rich-textarea><button aria-label="傳送訊息">↑</button>',
    input: '.ql-editor',
  },
};

for (const platform of /** @type {(keyof typeof LEFTOVER_PAGES)[]} */ (
  Object.keys(LEFTOVER_PAGES)
)) {
  test(`Injectors: ${platform} replaces text a failed send left in the input box`, async () => {
    const { JSDOM } = require('jsdom');
    const page = LEFTOVER_PAGES[platform];
    const dom = new JSDOM(`<!doctype html><body>${page.html}</body>`, {
      runScripts: 'outside-only',
    });
    emulateInsertText(dom);
    const doc = dom.window.document;
    const input = /** @type {HTMLElement} */ (doc.querySelector(page.input));
    input.getBoundingClientRect = () => /** @type {DOMRect} */ ({ width: 400, height: 40 });
    /** @type {string[]} */
    const sent = [];
    doc.querySelector('button')?.addEventListener('click', () => {
      sent.push(String(input.textContent));
      input.innerHTML = '<p></p>';
    });

    const result = await dom.window.eval(PLATFORM_INJECTORS[platform]('hello'));
    assert.strictEqual(result.ok, true);
    assert.deepStrictEqual(sent, ['hello']);
  });
}

/** A page still answering the last prompt: the send button has become a stop button. */
const BUSY_PAGES = {
  chatgpt: {
    html: '<div id="prompt-textarea" contenteditable="true"><p></p></div><button data-testid="stop-button" aria-label="停止串流">■</button>',
    input: '#prompt-textarea',
  },
  gemini: {
    html: '<rich-textarea><div class="ql-editor" contenteditable="true"><p></p></div></rich-textarea><button aria-label="停止回覆">■</button>',
    input: '.ql-editor',
  },
};

for (const platform of /** @type {(keyof typeof BUSY_PAGES)[]} */ (Object.keys(BUSY_PAGES))) {
  test(`Injectors: ${platform} does not count a reply already streaming as a send`, async () => {
    const { JSDOM } = require('jsdom');
    const page = BUSY_PAGES[platform];
    const dom = new JSDOM(`<!doctype html><body>${page.html}</body>`, {
      runScripts: 'outside-only',
    });
    const input = /** @type {HTMLElement} */ (dom.window.document.querySelector(page.input));
    input.getBoundingClientRect = () => /** @type {DOMRect} */ ({ width: 400, height: 40 });

    const result = await dom.window.eval(PLATFORM_INJECTORS[platform]('hello'));
    assert.strictEqual(result.ok, false);
    assert.match(result.error, /did not send the prompt/);
  });
}

test('Injectors: Grok never types into the extension prompt manager', async () => {
  const { JSDOM } = require('jsdom');
  // A conversation the account cannot open has no composer; only the Voyager prompt manager's
  // own textarea and a hidden measuring textarea are left on the page.
  const dom = new JSDOM(
    '<!doctype html><body class="gv-grok-page"><div class="gv-pm"><form>' +
      '<textarea class="gv-pm-input-text" placeholder="Prompt 文字"></textarea>' +
      '<button type="submit">儲存</button></form></div>' +
      // react-textarea-autosize's measuring copy, which Grok leaves on every page.
      '<textarea tabindex="-1" aria-hidden="true" style="visibility: hidden"></textarea></body>',
    { runScripts: 'outside-only' },
  );
  const areas = [...dom.window.document.querySelectorAll('textarea')];
  areas[0].getBoundingClientRect = () => /** @type {DOMRect} */ ({ width: 700, height: 80 });
  areas[1].getBoundingClientRect = () => /** @type {DOMRect} */ ({ width: 726, height: 14 });

  const result = await dom.window.eval(PLATFORM_INJECTORS.grok('hello'));
  assert.strictEqual(result.ok, false);
  assert.match(result.error, /input element not found/);
  assert.deepStrictEqual(
    areas.map((a) => a.value),
    ['', ''],
  );
});

test('dispatchUntilComposerReady: retries only the pages whose input box was not there yet', async () => {
  const { dispatchUntilComposerReady } = require('../injectors.js');
  /** @type {string[][]} */
  const calls = [];
  let grokTries = 0;
  const dispatch = async (/** @type {string[]} */ targets) => {
    calls.push(targets);
    /** @type {Record<string, unknown>} */
    const out = {};
    for (const t of targets) {
      if (t === 'grok' && ++grokTries < 3)
        out[t] = { ok: false, error: 'Grok input element not found' };
      else out[t] = { ok: true };
    }
    return out;
  };

  const results = await dispatchUntilComposerReady(dispatch, ['grok', 'gemini'], {
    waitMs: 10_000,
    sleep: async () => {},
  });

  assert.deepStrictEqual(results, { grok: { ok: true }, gemini: { ok: true } });
  assert.deepStrictEqual(calls, [['grok', 'gemini'], ['grok'], ['grok']]);
});

test('dispatchUntilComposerReady: gives up after the wait and never retries other failures', async () => {
  const { dispatchUntilComposerReady } = require('../injectors.js');
  let clock = 0;
  let calls = 0;
  const dispatch = async () => {
    calls += 1;
    return {
      grok: { ok: false, error: 'Grok input element not found' },
      claude: { ok: false, error: 'Claude did not send the prompt (it is still in the input box)' },
    };
  };

  const results = await dispatchUntilComposerReady(dispatch, ['grok', 'claude'], {
    waitMs: 3000,
    pollMs: 1000,
    now: () => clock,
    sleep: async (/** @type {number} */ ms) => {
      clock += ms;
    },
  });

  assert.strictEqual(calls, 4);
  assert.match(String(/** @type {any} */ (results.grok).error), /not found/);
  assert.match(String(/** @type {any} */ (results.claude).error), /did not send/);
});
