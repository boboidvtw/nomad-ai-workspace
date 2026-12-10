const test = require('node:test');
const assert = require('node:assert');
const { claimSingleInstance } = require('../single-instance.js');

/** @param {boolean} locked - whether another process already holds the lock */
function fakeApp(locked) {
  /** @type {Record<string, Function>} */
  const listeners = {};
  const app = {
    quits: 0,
    requestSingleInstanceLock: () => !locked,
    quit: () => {
      app.quits += 1;
    },
    on: (/** @type {string} */ event, /** @type {Function} */ fn) => {
      listeners[event] = fn;
    },
  };
  return { app, listeners };
}

test('the first Studio takes the lock and brings its window forward on a later launch', () => {
  const { app, listeners } = fakeApp(false);
  let shown = 0;

  assert.strictEqual(
    claimSingleInstance(app, () => (shown += 1), {}),
    true,
  );
  assert.strictEqual(app.quits, 0);
  listeners['second-instance']();
  assert.strictEqual(shown, 1);
});

test('a second Studio on the same profile quits instead of starting', () => {
  const { app, listeners } = fakeApp(true);
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.strictEqual(
      claimSingleInstance(app, () => {}, {}),
      false,
    );
  } finally {
    console.warn = warn;
  }
  assert.strictEqual(app.quits, 1);
  assert.strictEqual(listeners['second-instance'], undefined);
});

test('NOMAD_ALLOW_MULTIPLE_INSTANCES=1 skips the lock', () => {
  const { app } = fakeApp(true);

  assert.strictEqual(
    claimSingleInstance(app, () => {}, { NOMAD_ALLOW_MULTIPLE_INSTANCES: '1' }),
    true,
  );
  assert.strictEqual(app.quits, 0);
});
