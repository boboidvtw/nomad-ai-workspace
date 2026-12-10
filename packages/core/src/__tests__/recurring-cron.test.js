const { describe, it, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { TaskDispatcher } = require('../tasks/dispatcher');
const { RecurringScheduler, computeNextRunAt } = require('../tasks/recurring-scheduler');
const { parseCron, nextCronRun } = require('../tasks/cron');
const { buildScheduleCalendar } = require('../tasks/schedule-calendar');
const { ErrorCodes } = require('../error-codes');

const TAIPEI = 'Asia/Taipei';
const POLL_MS = 5000;

/**
 * @param {string} expr
 * @param {string} after
 * @param {string} [zone]
 * @returns {string}
 */
function next(expr, after, zone = 'UTC') {
  const res = nextCronRun(expr, Date.parse(after), zone);
  assert.strictEqual(res.success, true, res.message);
  return new Date(res.data).toISOString();
}

describe('Cron expressions: next occurrence', () => {
  it('reads the fields in the given time zone (09:00 Taipei is 01:00 UTC)', () => {
    assert.strictEqual(
      next('0 9 * * *', '2026-12-10T00:00:00Z', TAIPEI),
      '2026-12-10T01:00:00.000Z',
    );
    assert.strictEqual(
      next('0 9 * * *', '2026-12-10T00:00:00Z', 'UTC'),
      '2026-12-10T09:00:00.000Z',
    );
    assert.strictEqual(
      next('0 9 * * *', '2026-12-10T00:00:00Z', 'America/New_York'),
      '2026-12-10T14:00:00.000Z',
    );
  });

  it('is strictly after the given instant, so an occurrence is never returned twice', () => {
    assert.strictEqual(
      next('0 9 * * *', '2026-12-10T01:00:00Z', TAIPEI),
      '2026-12-11T01:00:00.000Z',
    );
    assert.strictEqual(
      next('0 9 * * *', '2026-12-10T00:59:59.999Z', TAIPEI),
      '2026-12-10T01:00:00.000Z',
    );
  });

  it('supports lists, ranges, steps, names and macros', () => {
    assert.strictEqual(next('*/15 * * * *', '2026-12-10T01:07:30Z'), '2026-12-10T01:15:00.000Z');
    assert.strictEqual(
      next('10-40/10 3 * * *', '2026-12-10T03:20:00Z'),
      '2026-12-10T03:30:00.000Z',
    );
    assert.strictEqual(next('5,50 * * * *', '2026-12-10T01:07:00Z'), '2026-12-10T01:50:00.000Z');
    // 2026-12-12 is a Saturday; the next weekday is Monday the 14th.
    assert.strictEqual(next('0 9 * * MON-FRI', '2026-12-12T00:00:00Z'), '2026-12-14T09:00:00.000Z');
    assert.strictEqual(next('0 0 1 jan *', '2026-12-10T00:00:00Z'), '2027-01-01T00:00:00.000Z');
    assert.strictEqual(next('0 12 * * 7', '2026-12-10T00:00:00Z'), '2026-12-13T12:00:00.000Z');
    assert.strictEqual(next('@weekly', '2026-12-10T00:00:00Z'), '2026-12-13T00:00:00.000Z');
    assert.strictEqual(next('@hourly', '2026-12-10T00:10:00Z'), '2026-12-10T01:00:00.000Z');
    assert.strictEqual(next('@daily', '2026-12-10T00:10:00Z'), '2026-12-11T00:00:00.000Z');
  });

  it('matches day-of-month OR day-of-week when both are restricted', () => {
    // Friday 2026-12-11 comes before the 13th.
    assert.strictEqual(next('0 0 13 * 5', '2026-12-10T00:00:00Z'), '2026-12-11T00:00:00.000Z');
    assert.strictEqual(next('0 0 13 * 5', '2026-12-11T00:00:00Z'), '2026-12-13T00:00:00.000Z');
  });

  it('finds leap days and rejects dates that never exist', () => {
    assert.strictEqual(next('0 0 29 2 *', '2026-12-10T00:00:00Z'), '2028-02-29T00:00:00.000Z');
    const res = nextCronRun('0 0 31 2 *', Date.parse('2026-12-10T00:00:00Z'), 'UTC');
    assert.strictEqual(res.success, false);
    assert.match(res.message, /never matches/);
  });

  it('skips a wall time lost to the DST jump and fires once in the repeated hour', () => {
    // New York springs forward on 2026-03-08: 02:30 does not exist that day.
    assert.strictEqual(
      next('30 2 * * *', '2026-03-08T05:00:00Z', 'America/New_York'),
      '2026-03-09T06:30:00.000Z',
    );
    // It falls back on 2026-11-01: 01:30 happens twice, the first one (EDT, 05:30Z) counts.
    assert.strictEqual(
      next('30 1 * * *', '2026-11-01T04:00:00Z', 'America/New_York'),
      '2026-11-01T05:30:00.000Z',
    );
    assert.strictEqual(
      next('30 1 * * *', '2026-11-01T05:30:00Z', 'America/New_York'),
      '2026-11-02T06:30:00.000Z',
    );
  });

  it('rejects malformed expressions with a message that names the problem', () => {
    const cases = [
      ['', /non-empty/],
      ['* * * *', /expected 5 fields.*got 4/],
      ['* * * * * *', /expected 5 fields.*got 6/],
      ['61 * * * *', /minute value "61"/],
      ['* 24 * * *', /hour value "24"/],
      ['* * 0 * *', /day-of-month value "0"/],
      ['* * * 13 *', /month value "13"/],
      ['* * * * 8', /day-of-week value "8"/],
      ['*/0 * * * *', /step "0"/],
      ['5-1 * * * *', /runs backwards/],
      ['a * * * *', /minute value "a"/],
      ['1,,2 * * * *', /malformed item/],
      ['@sometimes', /unknown macro/],
    ];
    for (const [expr, pattern] of cases) {
      const res = parseCron(expr);
      assert.strictEqual(res.success, false, String(expr));
      assert.strictEqual(res.errorCode, ErrorCodes.TASK_SCHEDULE_INVALID_010);
      assert.match(res.message, pattern, String(expr));
    }
    assert.strictEqual(parseCron(42).success, false);
    const zone = nextCronRun('* * * * *', 0, 'Mars/Base');
    assert.strictEqual(zone.success, false);
    assert.match(zone.message, /Unknown time zone "Mars\/Base"/);
  });
});

describe('RecurringScheduler: cron schedules', () => {
  /** @type {string} */
  let file;

  beforeEach(() => {
    file = path.join(os.tmpdir(), 'nomad-cron-' + Date.now() + '-' + Math.random() + '.json');
    // 2026-12-10 08:30 in Taipei
    mock.timers.enable({ apis: ['setInterval', 'Date'], now: Date.parse('2026-12-10T00:30:00Z') });
  });

  afterEach(() => {
    mock.timers.reset();
    fs.rmSync(file, { force: true });
  });

  /** @param {Partial<ConstructorParameters<typeof RecurringScheduler>[0]>} [options] */
  function makeScheduler(options = {}) {
    const dispatcher = new TaskDispatcher();
    const scheduler = new RecurringScheduler({
      dispatcher,
      storagePath: file,
      pollIntervalMs: POLL_MS,
      ...options,
    });
    return { dispatcher, scheduler };
  }

  const dailyNine = {
    id: 'daily-nine',
    name: 'Morning digest',
    cronExpr: '0 9 * * *',
    timeZone: TAIPEI,
    autoRun: false,
    taskTemplate: { title: 'Morning digest task', assignee: 'agent-local' },
  };

  /** Advance the fake clock one poll at a time and let async triggers settle. */
  async function advance(ms) {
    for (let elapsed = 0; elapsed < ms; elapsed += POLL_MS) {
      mock.timers.tick(POLL_MS);
      await new Promise((resolve) => setImmediate(resolve));
    }
  }

  /** @param {TaskDispatcher} dispatcher */
  const runs = (dispatcher, id = 'daily-nine') =>
    dispatcher.listTasks({}).filter((t) => t.metadata.triggeredByScheduleId === id).length;

  it('arms nextRunAt at the next cron occurrence in the schedule time zone', () => {
    const { scheduler } = makeScheduler({ autoPersist: false });
    const res = scheduler.addSchedule({ ...dailyNine, intervalMs: 60000 });
    assert.strictEqual(res.success, true, res.message);
    // cronExpr wins over intervalMs: 09:00 Taipei is 01:00Z, not now + 60s.
    assert.strictEqual(res.data.nextRunAt, '2026-12-10T01:00:00.000Z');
    assert.strictEqual(res.data.cronExpr, '0 9 * * *');
    assert.strictEqual(res.data.timeZone, TAIPEI);
  });

  it('defaults to the machine time zone when none is given', () => {
    const { scheduler } = makeScheduler({ autoPersist: false });
    const res = scheduler.addSchedule({
      ...dailyNine,
      timeZone: undefined,
      cronExpr: '*/10 * * * *',
    });
    assert.strictEqual(res.success, true, res.message);
    assert.strictEqual(res.data.timeZone, null);
    assert.strictEqual(res.data.nextRunAt, '2026-12-10T00:40:00.000Z');
  });

  it('rejects an invalid expression or time zone instead of saving a schedule that never fires', () => {
    const { scheduler } = makeScheduler({ autoPersist: false });
    const bad = scheduler.addSchedule({ ...dailyNine, id: 'bad', cronExpr: '99 9 * * *' });
    assert.strictEqual(bad.success, false);
    assert.strictEqual(bad.errorCode, ErrorCodes.TASK_SCHEDULE_INVALID_010);
    assert.match(bad.message, /minute value "99"/);
    assert.strictEqual(scheduler.getSchedule('bad'), null);

    const never = scheduler.addSchedule({ ...dailyNine, id: 'never', cronExpr: '0 0 31 2 *' });
    assert.strictEqual(never.success, false);
    assert.strictEqual(scheduler.getSchedule('never'), null);

    const zone = scheduler.addSchedule({ ...dailyNine, id: 'zone', timeZone: 'Mars/Base' });
    assert.strictEqual(zone.success, false);
    assert.match(zone.message, /Unknown time zone/);
    assert.strictEqual(scheduler.getSchedule('zone'), null);
  });

  it('fires at the cron time, not before, and re-arms for the next occurrence', async () => {
    const { dispatcher, scheduler } = makeScheduler({ autoPersist: false });
    scheduler.addSchedule(dailyNine);
    scheduler.start();
    try {
      await advance(29 * 60000); // 08:59
      assert.strictEqual(runs(dispatcher), 0);

      await advance(2 * 60000); // 09:01
      assert.strictEqual(runs(dispatcher), 1);
      const after = scheduler.getSchedule('daily-nine');
      assert.strictEqual(after.runCount, 1);
      assert.strictEqual(after.nextRunAt, '2026-12-11T01:00:00.000Z');
      assert.ok(after.lastRunAt);

      // Many polls later on the same day: still one run, no double fire.
      await advance(10 * 3600000);
      assert.strictEqual(runs(dispatcher), 1);

      // And it fires again the next morning.
      await advance(14 * 3600000);
      assert.strictEqual(runs(dispatcher), 2);
      assert.strictEqual(scheduler.getSchedule('daily-nine').nextRunAt, '2026-12-12T01:00:00.000Z');
    } finally {
      scheduler.stop();
    }
  });

  it('records the run and emits events like any other schedule type', async () => {
    const events = [];
    const { dispatcher, scheduler } = makeScheduler({
      autoPersist: true,
      onScheduleEvent: (type, data) => events.push([type, data]),
    });
    scheduler.addSchedule(dailyNine);
    scheduler.start();
    try {
      await advance(31 * 60000);
    } finally {
      scheduler.stop();
    }
    const triggered = events.filter(([type]) => type === 'schedule:triggered');
    assert.strictEqual(triggered.length, 1);
    assert.strictEqual(triggered[0][1].task.metadata.triggeredByScheduleId, 'daily-nine');
    assert.strictEqual(triggered[0][1].task.metadata.scheduledName, 'Morning digest');
    assert.strictEqual(runs(dispatcher), 1);
    const saved = JSON.parse(fs.readFileSync(file, 'utf8')).find((s) => s.id === 'daily-nine');
    assert.strictEqual(saved.runCount, 1);
    assert.strictEqual(saved.nextRunAt, '2026-12-11T01:00:00.000Z');
  });

  it('keeps the scheduled run when it is triggered by hand beforehand', async () => {
    const { dispatcher, scheduler } = makeScheduler({ autoPersist: false });
    scheduler.addSchedule(dailyNine);
    const res = await scheduler.triggerSchedule('daily-nine');
    assert.strictEqual(res.success, true);
    assert.strictEqual(scheduler.getSchedule('daily-nine').nextRunAt, '2026-12-10T01:00:00.000Z');
    scheduler.start();
    try {
      await advance(31 * 60000);
    } finally {
      scheduler.stop();
    }
    assert.strictEqual(runs(dispatcher), 2);
  });

  it('survives a restart: the persisted next run time is honoured and nothing double fires', async () => {
    const first = makeScheduler();
    first.scheduler.addSchedule(dailyNine);
    first.scheduler.start();
    await advance(31 * 60000); // fires at 09:00, persisted
    first.scheduler.stop();
    assert.strictEqual(runs(first.dispatcher), 1);

    // Restart one hour later with a fresh process state.
    mock.timers.setTime(Date.parse('2026-12-10T02:00:00Z'));
    const second = makeScheduler();
    const loaded = second.scheduler.loadFromDisk();
    assert.strictEqual(loaded.success, true);
    assert.deepStrictEqual(loaded.data.invalidSchedules, []);
    assert.strictEqual(
      second.scheduler.getSchedule('daily-nine').nextRunAt,
      '2026-12-11T01:00:00.000Z',
    );
    second.scheduler.start();
    try {
      await advance(60 * 60000);
      assert.strictEqual(runs(second.dispatcher), 0);
      await advance(23 * 3600000);
      assert.strictEqual(runs(second.dispatcher), 1);
    } finally {
      second.scheduler.stop();
    }
  });

  it('catches up a run missed while closed exactly once, never a burst', async () => {
    const first = makeScheduler();
    first.scheduler.addSchedule(dailyNine);
    first.scheduler.stop();
    assert.strictEqual(
      first.scheduler.getSchedule('daily-nine').nextRunAt,
      '2026-12-10T01:00:00.000Z',
    );

    // The app stays closed for three and a half days (Dec 13, 18:00 Taipei).
    mock.timers.setTime(Date.parse('2026-12-13T10:00:00Z'));
    const second = makeScheduler();
    assert.strictEqual(second.scheduler.loadFromDisk().success, true);
    // The overdue time is kept so the first poll fires it once...
    assert.strictEqual(
      second.scheduler.getSchedule('daily-nine').nextRunAt,
      '2026-12-10T01:00:00.000Z',
    );
    second.scheduler.start();
    try {
      await advance(10 * POLL_MS);
      // ...and exactly one run happened (not one per missed day), then it jumped ahead.
      assert.strictEqual(runs(second.dispatcher), 1);
      assert.strictEqual(
        second.scheduler.getSchedule('daily-nine').nextRunAt,
        '2026-12-14T01:00:00.000Z',
      );
    } finally {
      second.scheduler.stop();
    }
  });

  it('pulls back a nextRunAt that is later than the next occurrence (hand-edited file)', () => {
    fs.writeFileSync(
      file,
      JSON.stringify([
        {
          ...dailyNine,
          intervalMs: 300000,
          enabled: true,
          runCount: 0,
          createdAt: '2026-12-01T00:00:00.000Z',
          nextRunAt: '2027-06-01T00:00:00.000Z',
          taskTemplate: dailyNine.taskTemplate,
        },
        {
          ...dailyNine,
          id: 'no-next',
          intervalMs: 300000,
          enabled: true,
          runCount: 0,
          createdAt: '2026-12-01T00:00:00.000Z',
          nextRunAt: 'garbage',
        },
      ]),
    );
    const { scheduler } = makeScheduler({ autoPersist: false });
    assert.strictEqual(scheduler.loadFromDisk().success, true);
    assert.strictEqual(scheduler.getSchedule('daily-nine').nextRunAt, '2026-12-10T01:00:00.000Z');
    assert.strictEqual(scheduler.getSchedule('no-next').nextRunAt, '2026-12-10T01:00:00.000Z');
  });

  it('switches off a stored schedule whose expression is invalid and says why', async () => {
    fs.writeFileSync(
      file,
      JSON.stringify([
        {
          ...dailyNine,
          id: 'broken',
          cronExpr: 'every morning',
          intervalMs: 5000,
          enabled: true,
          runCount: 0,
          createdAt: '2026-12-01T00:00:00.000Z',
          nextRunAt: '2026-12-01T00:00:00.000Z',
        },
      ]),
    );
    const events = [];
    const warn = mock.method(console, 'warn', () => {});
    const { dispatcher, scheduler } = makeScheduler({
      autoPersist: false,
      onScheduleEvent: (type, data) => events.push([type, data]),
    });
    const loaded = scheduler.loadFromDisk();
    assert.strictEqual(loaded.success, true);
    assert.strictEqual(loaded.data.invalidSchedules.length, 1);
    assert.strictEqual(loaded.data.invalidSchedules[0].id, 'broken');
    const broken = scheduler.getSchedule('broken');
    assert.strictEqual(broken.enabled, false);
    assert.match(broken.lastError, /expected 5 fields/);
    assert.ok(broken.lastErrorAt);
    assert.strictEqual(events.filter(([type]) => type === 'schedule:failed').length, 1);
    assert.ok(warn.mock.calls.length >= 1);

    scheduler.start();
    try {
      await advance(30 * 1000);
    } finally {
      scheduler.stop();
    }
    assert.strictEqual(runs(dispatcher, 'broken'), 0);

    // Re-enabling it reports the error instead of silently doing nothing.
    const toggled = scheduler.toggleSchedule('broken', true);
    assert.strictEqual(toggled.success, false);
    assert.match(toggled.message, /expected 5 fields/);
    assert.strictEqual(scheduler.getSchedule('broken').enabled, false);
  });

  it('recomputes the next run when a cron schedule is re-enabled', () => {
    const { scheduler } = makeScheduler({ autoPersist: false });
    scheduler.addSchedule(dailyNine);
    scheduler.toggleSchedule('daily-nine', false);
    mock.timers.setTime(Date.parse('2026-12-10T05:00:00Z')); // 13:00 Taipei
    const res = scheduler.toggleSchedule('daily-nine', true);
    assert.strictEqual(res.success, true);
    assert.strictEqual(res.data.nextRunAt, '2026-12-11T01:00:00.000Z');
  });

  it('keeps interval schedules working as before', async () => {
    const { dispatcher, scheduler } = makeScheduler({ autoPersist: false });
    const res = scheduler.addSchedule({
      id: 'interval',
      name: 'Every minute',
      intervalMs: 60000,
      autoRun: false,
      taskTemplate: { title: 'Tick', assignee: 'agent-local' },
    });
    assert.strictEqual(res.data.cronExpr, null);
    assert.strictEqual(res.data.nextRunAt, '2026-12-10T00:31:00.000Z');
    scheduler.start();
    try {
      await advance(3 * 60000 + POLL_MS);
    } finally {
      scheduler.stop();
    }
    assert.strictEqual(runs(dispatcher, 'interval'), 3);
  });
});

describe('Schedule calendar: cron schedules', () => {
  const NOW = '2026-12-10T00:30:00Z';

  /** @param {Record<string, unknown>} overrides */
  function cronSchedule(overrides = {}) {
    return {
      id: 'daily-nine',
      name: 'Morning digest',
      intervalMs: 300000,
      cronExpr: '0 9 * * *',
      timeZone: TAIPEI,
      taskTemplate: { title: 'Digest', assignee: 'agent-local' },
      enabled: true,
      autoRun: false,
      runCount: 0,
      createdAt: '2026-12-01T00:00:00.000Z',
      nextRunAt: '2026-12-10T01:00:00.000Z',
      ...overrides,
    };
  }

  it('projects the cron occurrences, one per day, at the scheduler time zone', () => {
    const res = buildScheduleCalendar({
      schedules: [cronSchedule()],
      from: '2026-12-09T16:00:00.000Z', // Dec 10 00:00 Taipei
      to: '2026-12-12T16:00:00.000Z',
      timeZone: TAIPEI,
      now: NOW,
    });
    assert.strictEqual(res.success, true, res.message);
    assert.deepStrictEqual(
      res.data.days.map((d) => [d.date, d.items[0].count, d.items[0].firstAt]),
      [
        ['2026-12-10', 1, '2026-12-10T01:00:00.000Z'],
        ['2026-12-11', 1, '2026-12-11T01:00:00.000Z'],
        ['2026-12-12', 1, '2026-12-12T01:00:00.000Z'],
      ],
    );
  });

  it('counts several runs per day and starts a window that opens later correctly', () => {
    const res = buildScheduleCalendar({
      schedules: [
        cronSchedule({
          cronExpr: '0 */6 * * *',
          timeZone: 'UTC',
          nextRunAt: '2026-12-10T06:00:00.000Z',
        }),
      ],
      from: '2026-12-20T00:00:00.000Z',
      to: '2026-12-21T00:00:00.000Z',
      timeZone: 'UTC',
      now: NOW,
    });
    assert.strictEqual(res.success, true, res.message);
    assert.strictEqual(res.data.days[0].items[0].count, 4);
    assert.strictEqual(res.data.days[0].items[0].firstAt, '2026-12-20T00:00:00.000Z');
  });

  it('shows an overdue schedule firing now, then following the cron', () => {
    const res = buildScheduleCalendar({
      schedules: [cronSchedule({ nextRunAt: '2026-12-01T01:00:00.000Z' })],
      from: '2026-12-10T00:00:00.000Z',
      to: '2026-12-12T00:00:00.000Z',
      timeZone: 'UTC',
      now: NOW,
    });
    assert.deepStrictEqual(
      res.data.days.map((d) => [d.date, d.items[0].firstAt]),
      [
        ['2026-12-10', '2026-12-10T00:30:00.000Z'],
        ['2026-12-11', '2026-12-11T01:00:00.000Z'],
      ],
    );
  });

  it('plans nothing for disabled or invalid schedules', () => {
    const res = buildScheduleCalendar({
      schedules: [cronSchedule({ enabled: false }), cronSchedule({ id: 'b', cronExpr: 'nope' })],
      from: '2026-12-10T00:00:00.000Z',
      to: '2026-12-12T00:00:00.000Z',
      timeZone: 'UTC',
      now: NOW,
    });
    assert.deepStrictEqual(res.data.days, []);
  });

  it('predicts exactly the times the scheduler then fires at', () => {
    mock.timers.enable({ apis: ['Date'], now: Date.parse(NOW) });
    try {
      const scheduler = new RecurringScheduler({
        dispatcher: new TaskDispatcher(),
        autoPersist: false,
      });
      const added = scheduler.addSchedule({
        id: 'agree',
        name: 'Agree',
        cronExpr: '15 8,17 * * MON-FRI',
        timeZone: TAIPEI,
        taskTemplate: { title: 'Agree', assignee: 'agent-local' },
      });
      assert.strictEqual(added.success, true, added.message);

      // Walk the scheduler's own next-run chain for two weeks, from the state it was added in.
      const initial = { ...added.data };
      const fired = [];
      let cursor = Date.parse(added.data.nextRunAt);
      const end = Date.parse('2026-12-24T00:30:00Z');
      while (cursor < end) {
        fired.push(new Date(cursor).toISOString());
        mock.timers.setTime(cursor + 1000);
        // Same step triggerSchedule takes after a run.
        const following = computeNextRunAt(initial, Date.now());
        assert.strictEqual(following.success, true);
        cursor = Date.parse(following.data);
      }

      const cal = buildScheduleCalendar({
        schedules: [initial],
        from: '2026-12-10T00:00:00.000Z',
        to: '2026-12-24T00:30:00.000Z',
        timeZone: 'UTC',
        now: NOW,
      });
      const projected = cal.data.days.reduce((n, d) => n + d.items[0].count, 0);
      assert.strictEqual(projected, fired.length);
      assert.ok(fired.length >= 18);
      assert.strictEqual(fired[0], '2026-12-10T09:15:00.000Z');
    } finally {
      mock.timers.reset();
    }
  });
});
