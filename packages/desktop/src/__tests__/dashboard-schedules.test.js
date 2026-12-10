const test = require('node:test');
const assert = require('node:assert');
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('node:fs');
const path = require('node:path');
const { composeDashboard } = require('@nomad/dashboard');

const HTML = composeDashboard(
  fs.readFileSync(path.join(__dirname, '../../../dashboard/index.html'), 'utf8'),
);
/** @type {any[]} */
const openWindows = [];

/** @param {{ fail?: string }} [opts] */
async function loadDashboard(opts = {}) {
  /** @type {Array<{ url: string, method: string, body: any }>} */
  const calls = [];
  /** @type {string[]} */
  const alerts = [];
  const dom = new JSDOM(HTML, {
    url: 'http://127.0.0.1:8765/dashboard',
    runScripts: 'dangerously',
    virtualConsole: new VirtualConsole(),
    beforeParse(window) {
      window.alert = (/** @type {string} */ m) => alerts.push(String(m));
      window.confirm = () => true;
      // @ts-ignore - minimal stub
      window.EventSource = class {
        close() {}
      };
      // @ts-ignore - minimal stub
      window.fetch = async (url, options = {}) => {
        const method = options.method || 'GET';
        calls.push({
          url: String(url),
          method,
          body: options.body ? JSON.parse(options.body) : null,
        });
        const failing =
          opts.fail && method === 'POST' && String(url).endsWith('/api/tasks/schedule');
        return {
          ok: !failing,
          status: failing ? 400 : 200,
          json: async () =>
            failing ? { success: false, message: opts.fail } : { success: true, data: [] },
          text: async () => '',
        };
      };
    },
  });
  openWindows.push(dom.window);
  await new Promise((resolve) => setTimeout(resolve, 60));
  return { window: dom.window, document: dom.window.document, calls, alerts };
}

test.afterEach(() => {
  while (openWindows.length) openWindows.pop().close();
});

/**
 * @param {Document} document
 * @param {Record<string, string>} values
 */
function fill(document, values) {
  for (const [id, value] of Object.entries(values)) {
    /** @type {HTMLInputElement} */ (document.getElementById(id)).value = value;
  }
}

const postOf = (/** @type {Array<{ url: string, method: string, body: any }>} */ calls) =>
  calls.find((c) => c.method === 'POST' && c.url.endsWith('/api/tasks/schedule'));

test('Schedules: a cron schedule is sent with its expression and time zone, not an interval', async () => {
  const { window, document, calls } = await loadDashboard();
  window.openCreateScheduleModal();
  fill(document, {
    'modal-sched-name': '早晨摘要',
    'modal-sched-task-title': '整理今天的待辦',
    'modal-sched-interval': 'cron',
  });
  window.onScheduleIntervalChange();
  assert.strictEqual(document.getElementById('modal-sched-cron-group').style.display, 'block');
  fill(document, { 'modal-sched-cron': '0 9 * * 1-5', 'modal-sched-tz': 'Asia/Taipei' });

  await window.submitCreateSchedule();

  const body = postOf(calls)?.body;
  assert.strictEqual(body.cronExpr, '0 9 * * 1-5');
  assert.strictEqual(body.timeZone, 'Asia/Taipei');
  assert.strictEqual('intervalMs' in body, false);
  assert.strictEqual(document.getElementById('modal-sched-cron-group').style.display, 'none');
});

test('Schedules: an interval schedule is sent as before', async () => {
  const { window, document, calls } = await loadDashboard();
  fill(document, {
    'modal-sched-name': '巡檢',
    'modal-sched-task-title': '看服務',
    'modal-sched-interval': '900000',
  });

  await window.submitCreateSchedule();

  const body = postOf(calls)?.body;
  assert.strictEqual(body.intervalMs, 900000);
  assert.strictEqual('cronExpr' in body, false);
});

test('Schedules: cron without an expression is not sent', async () => {
  const { window, document, calls, alerts } = await loadDashboard();
  fill(document, {
    'modal-sched-name': '巡檢',
    'modal-sched-task-title': '看服務',
    'modal-sched-interval': 'cron',
  });

  await window.submitCreateSchedule();

  assert.strictEqual(postOf(calls), undefined);
  assert.match(alerts.at(-1) || '', /cron/);
});

test("Schedules: the server's reason for refusing a cron schedule is shown", async () => {
  const { window, document, alerts } = await loadDashboard({
    fail: 'Invalid cron expression: minute field "99" is out of range',
  });
  fill(document, {
    'modal-sched-name': '巡檢',
    'modal-sched-task-title': '看服務',
    'modal-sched-interval': 'cron',
    'modal-sched-cron': '99 * * * *',
  });

  await window.submitCreateSchedule();

  assert.match(alerts.at(-1) || '', /建立定時排程失敗[\s\S]*out of range/);
});

test('Schedules: a cron schedule card shows its expression and time zone, escaped', async () => {
  const { window, document } = await loadDashboard();

  window.renderSchedules([
    {
      id: 's1',
      name: '早晨摘要',
      enabled: true,
      intervalMs: 300000,
      cronExpr: '0 9 * * *',
      timeZone: '<b>Asia/Taipei</b>',
      runCount: 0,
      taskTemplate: { title: '整理', assignee: '' },
    },
  ]);

  const card = /** @type {HTMLElement} */ (document.getElementById('schedules-container'));
  assert.match(card.textContent || '', /cron 0 9 \* \* \*（<b>Asia\/Taipei<\/b>）/);
  assert.strictEqual(card.querySelector('b'), null);
  assert.doesNotMatch(card.textContent || '', /每 5 分鐘/);
});
