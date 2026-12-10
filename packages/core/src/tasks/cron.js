/**
 * Nomad Shared Core - Cron expressions
 * Zero-dependency 5-field cron parser and "next occurrence" search, evaluated in an IANA time zone.
 * Shared by RecurringScheduler (execution) and buildScheduleCalendar (projection) so both always
 * agree on when a cron schedule fires.
 * Governed by AGENTS.md Section 6 Result Pattern & Error Codes.
 *
 * Supported: minute hour day-of-month month day-of-week, with *, lists (1,5), ranges (1-5),
 * steps (star/15, 10-40/10), month names (JAN-DEC), weekday names (SUN-SAT, 7 is also Sunday) and
 * the macros @yearly @annually @monthly @weekly @daily @midnight @hourly. When both day-of-month
 * and day-of-week are restricted, a day matches if either does (Vixie cron semantics).
 * A wall-clock time that does not exist (the hour skipped by a DST jump) is skipped for that day;
 * a time that occurs twice (the DST fall-back hour) fires once, at its first occurrence.
 */

const { ok, err } = require('../result');
const { ErrorCodes } = require('../error-codes');

const MINUTE_MS = 60000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** How far ahead to look before deciding an expression never matches (covers Feb 29). */
const MAX_SEARCH_DAYS = 366 * 8;
/** Offsets are cached per 15-minute bucket; every real UTC transition falls on such a boundary. */
const OFFSET_BUCKET_MS = 15 * MINUTE_MS;
const OFFSET_CACHE_LIMIT = 20000;

const MACROS = Object.freeze({
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
});

const MONTH_NAMES = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
];
const WEEKDAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/**
 * @typedef {Object} CronFieldSpec
 * @property {string} label
 * @property {number} min
 * @property {number} max
 * @property {string[]} [names] - names[i] stands for the number offset + i
 * @property {number} [offset]
 *
 * @typedef {Object} ParsedCron
 * @property {string} expression - The normalised 5-field expression
 * @property {number[]} minutes
 * @property {number[]} hours
 * @property {Set<number>} daysOfMonth
 * @property {Set<number>} months
 * @property {Set<number>} daysOfWeek - 0-6, Sunday is 0
 * @property {boolean} anyDayOfMonth
 * @property {boolean} anyDayOfWeek
 */

/** @type {CronFieldSpec[]} */
const FIELD_SPECS = [
  { label: 'minute', min: 0, max: 59 },
  { label: 'hour', min: 0, max: 23 },
  { label: 'day-of-month', min: 1, max: 31 },
  { label: 'month', min: 1, max: 12, names: MONTH_NAMES, offset: 1 },
  { label: 'day-of-week', min: 0, max: 7, names: WEEKDAY_NAMES, offset: 0 },
];

/**
 * @param {string} token
 * @param {CronFieldSpec} spec
 * @returns {number | null}
 */
function parseValue(token, spec) {
  if (/^\d+$/.test(token)) {
    const n = Number(token);
    return n >= spec.min && n <= spec.max ? n : null;
  }
  if (spec.names) {
    const idx = spec.names.indexOf(token.toUpperCase());
    if (idx >= 0) return idx + (spec.offset || 0);
  }
  return null;
}

/**
 * @param {string} text
 * @param {CronFieldSpec} spec
 * @returns {{ values: Set<number>, any: boolean } | { error: string }}
 */
function parseField(text, spec) {
  /** @type {Set<number>} */
  const values = new Set();
  for (const item of text.split(',')) {
    const [rangePart, stepPart, extra] = item.split('/');
    if (!rangePart || extra !== undefined || stepPart === '') {
      return { error: spec.label + ' field has an empty or malformed item "' + item + '"' };
    }
    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart) || Number(stepPart) < 1) {
        return { error: spec.label + ' step "' + stepPart + '" must be a positive integer' };
      }
      step = Number(stepPart);
    }
    let lo;
    let hi;
    if (rangePart === '*') {
      lo = spec.min;
      hi = spec.max === 7 ? 6 : spec.max;
    } else {
      const [loText, hiText, more] = rangePart.split('-');
      if (more !== undefined) {
        return { error: spec.label + ' range "' + rangePart + '" is malformed' };
      }
      const loValue = parseValue(loText, spec);
      if (loValue === null) {
        return {
          error: spec.label + ' value "' + loText + '" is outside ' + spec.min + '-' + spec.max,
        };
      }
      lo = loValue;
      if (hiText === undefined) {
        hi = stepPart === undefined ? lo : spec.max;
      } else {
        const hiValue = parseValue(hiText, spec);
        if (hiValue === null) {
          return {
            error: spec.label + ' value "' + hiText + '" is outside ' + spec.min + '-' + spec.max,
          };
        }
        hi = hiValue;
      }
      if (lo > hi) {
        return { error: spec.label + ' range "' + rangePart + '" runs backwards' };
      }
    }
    for (let v = lo; v <= hi; v += step) values.add(spec.max === 7 && v === 7 ? 0 : v);
  }
  return { values, any: text.startsWith('*') };
}

/**
 * @param {unknown} expression
 * @returns {import('../result').UnitResult<ParsedCron>}
 */
function parseCron(expression) {
  if (typeof expression !== 'string' || !expression.trim()) {
    return err(ErrorCodes.TASK_SCHEDULE_INVALID_010, 'cronExpr must be a non-empty string');
  }
  const trimmed = expression.trim();
  const macro = /** @type {Record<string, string>} */ (MACROS)[trimmed.toLowerCase()];
  if (trimmed.startsWith('@') && !macro) {
    return err(
      ErrorCodes.TASK_SCHEDULE_INVALID_010,
      'Invalid cronExpr "' +
        trimmed +
        '": unknown macro (use ' +
        Object.keys(MACROS).join(', ') +
        ')',
    );
  }
  const normalised = macro || trimmed.split(/\s+/).join(' ');
  const parts = normalised.split(' ');
  if (parts.length !== 5) {
    return err(
      ErrorCodes.TASK_SCHEDULE_INVALID_010,
      'Invalid cronExpr "' +
        trimmed +
        '": expected 5 fields (minute hour day-of-month month day-of-week), got ' +
        parts.length,
    );
  }
  /** @type {Array<{ values: Set<number>, any: boolean }>} */
  const fields = [];
  for (let i = 0; i < 5; i += 1) {
    const parsed = parseField(parts[i], FIELD_SPECS[i]);
    if ('error' in parsed) {
      return err(
        ErrorCodes.TASK_SCHEDULE_INVALID_010,
        'Invalid cronExpr "' + trimmed + '": ' + parsed.error,
      );
    }
    fields.push(parsed);
  }
  const byNumber = (/** @type {number} */ a, /** @type {number} */ b) => a - b;
  return ok({
    expression: normalised,
    minutes: [...fields[0].values].sort(byNumber),
    hours: [...fields[1].values].sort(byNumber),
    daysOfMonth: fields[2].values,
    months: fields[3].values,
    daysOfWeek: fields[4].values,
    anyDayOfMonth: fields[2].any,
    anyDayOfWeek: fields[4].any,
  });
}

/** @returns {string} IANA zone of the machine this process runs on. */
function localTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

/** @type {Map<string, Intl.DateTimeFormat>} */
const formatters = new Map();
/** @type {Map<string, number>} */
const offsetCache = new Map();

/**
 * @param {string} timeZone
 * @returns {Intl.DateTimeFormat}
 */
function formatterFor(timeZone) {
  let format = formatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(timeZone, format);
  }
  return format;
}

/**
 * @param {unknown} timeZone
 * @returns {boolean}
 */
function isValidTimeZone(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone) return false;
  try {
    formatterFor(timeZone);
    return true;
  } catch {
    return false;
  }
}

/**
 * Milliseconds the zone is ahead of UTC at an instant.
 * @param {string} timeZone
 * @param {number} ms
 * @returns {number}
 */
function rawOffsetMs(timeZone, ms) {
  /** @type {Record<string, number>} */
  const p = {};
  for (const part of formatterFor(timeZone).formatToParts(ms)) {
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  }
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
  return wall - Math.floor(ms / 1000) * 1000;
}

/**
 * @param {string} timeZone
 * @param {number} ms
 * @returns {number}
 */
function offsetMs(timeZone, ms) {
  const bucket = Math.floor(ms / OFFSET_BUCKET_MS);
  const start = bucket * OFFSET_BUCKET_MS;
  const key = timeZone + '|' + bucket;
  const cached = offsetCache.get(key);
  if (cached !== undefined) return cached;
  const first = rawOffsetMs(timeZone, start);
  // A transition inside the bucket makes the offset ambiguous, so only cache a stable bucket.
  if (first !== rawOffsetMs(timeZone, start + OFFSET_BUCKET_MS - 1))
    return rawOffsetMs(timeZone, ms);
  if (offsetCache.size >= OFFSET_CACHE_LIMIT) offsetCache.clear();
  offsetCache.set(key, first);
  return first;
}

/**
 * The UTC instant at which the zone's wall clock reads the given time, or null when that wall time
 * does not exist (DST gap). When it occurs twice (DST overlap) the earlier instant wins.
 * @param {string} timeZone
 * @param {{ year: number, month: number, day: number, hour: number, minute: number }} wall
 * @returns {number | null}
 */
function wallToUtc(timeZone, wall) {
  const asUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute);
  const candidates = new Set([
    asUtc - offsetMs(timeZone, asUtc - DAY_MS),
    asUtc - offsetMs(timeZone, asUtc + DAY_MS),
  ]);
  let best = null;
  for (const candidate of candidates) {
    if (asUtc - offsetMs(timeZone, candidate) !== candidate) continue;
    if (best === null || candidate < best) best = candidate;
  }
  return best;
}

/**
 * @param {ParsedCron} cron
 * @param {number} day
 * @param {number} weekday
 * @returns {boolean}
 */
function dayMatches(cron, day, weekday) {
  const byMonthDay = cron.daysOfMonth.has(day);
  const byWeekday = cron.daysOfWeek.has(weekday);
  if (cron.anyDayOfMonth && cron.anyDayOfWeek) return true;
  if (cron.anyDayOfMonth) return byWeekday;
  if (cron.anyDayOfWeek) return byMonthDay;
  return byMonthDay || byWeekday;
}

/**
 * The first fire time strictly after afterMs.
 * @param {string | ParsedCron} cron - Expression or an already parsed one
 * @param {number} afterMs
 * @param {string} [timeZone] - IANA zone; defaults to the machine's zone
 * @returns {import('../result').UnitResult<number>}
 */
function nextCronRun(cron, afterMs, timeZone) {
  /** @type {ParsedCron} */
  let parsed;
  if (typeof cron === 'string') {
    const res = parseCron(cron);
    if (!res.success) return res;
    parsed = res.data;
  } else {
    parsed = cron;
  }
  const zone = timeZone || localTimeZone();
  if (!isValidTimeZone(zone)) {
    return err(ErrorCodes.TASK_SCHEDULE_INVALID_010, 'Unknown time zone "' + zone + '"');
  }
  if (!Number.isFinite(afterMs)) {
    return err(ErrorCodes.TASK_SCHEDULE_INVALID_010, 'afterMs must be a finite timestamp');
  }

  const local = new Date(afterMs + offsetMs(zone, afterMs));
  const startMinuteOfDay = local.getUTCHours() * 60 + local.getUTCMinutes();
  const baseDay = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  for (let i = 0; i <= MAX_SEARCH_DAYS; i += 1) {
    const date = new Date(baseDay + i * DAY_MS);
    if (!parsed.months.has(date.getUTCMonth() + 1)) continue;
    if (!dayMatches(parsed, date.getUTCDate(), date.getUTCDay())) continue;
    for (const hour of parsed.hours) {
      for (const minute of parsed.minutes) {
        if (i === 0 && hour * 60 + minute < startMinuteOfDay) continue;
        const at = wallToUtc(zone, {
          year: date.getUTCFullYear(),
          month: date.getUTCMonth() + 1,
          day: date.getUTCDate(),
          hour,
          minute,
        });
        if (at !== null && at > afterMs) return ok(at);
      }
    }
  }
  return err(
    ErrorCodes.TASK_SCHEDULE_INVALID_010,
    'cronExpr "' + parsed.expression + '" never matches a real date',
  );
}

module.exports = {
  MACROS,
  parseCron,
  nextCronRun,
  isValidTimeZone,
  localTimeZone,
};
