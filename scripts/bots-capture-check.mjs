/**
 * Real-platform check for SPEC-AGENT-BOTS §11.3: reply capture rate per webview bot.
 *
 * Sends N probe messages to each bot through the running Studio bridge
 * (`POST /api/bots/messages`) and counts how often the captured reply contains the
 * probe's one-time code. Also records each bot's canonical chat URL, so a second run
 * after restarting Studio shows whether the permanent chat survived.
 *
 *   node scripts/bots-capture-check.mjs --bots grok --runs 3      # 3 messages to @grok
 *   node scripts/bots-capture-check.mjs --all --runs 10 --yes     # every webview bot, 10 each
 *
 * Options: --runs <n> (10), --bots <handle|platform,...>, --all (every webview bot),
 * --port <n> (8765), --target <ratio> (0.9), --yes (allow more than 10 messages),
 * --keep-going (do not stop a bot after 2 failed runs in a row).
 * Reports go to ~/.nomad/capture-checks/<timestamp>.json.
 *
 * Every probe is a real message in the user's own AI accounts, so the script names its bots
 * explicitly (--bots, or --all), asks for --yes above a small total, and stops probing a bot
 * whose runs keep failing instead of sending the rest of its runs into a broken page.
 * The auth token is read from NOMAD_DAEMON_TOKEN or ~/.nomad/daemon-token and is never printed.
 */

/* oxlint-disable no-console -- local CLI check; printing progress and the summary is its job */

import { randomBytes } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEBVIEW_PLATFORMS = ['claude', 'chatgpt', 'gemini', 'grok', 'copilot', 'perplexity'];
const REPORT_DIR = path.join(homedir(), '.nomad', 'capture-checks');
/** Above this many messages in one run the script wants --yes. */
export const MAX_UNCONFIRMED_MESSAGES = 10;
/** A bot whose runs fail this many times in a row gets no more probes (unless --keep-going). */
export const MAX_CONSECUTIVE_FAILURES = 2;
const DEFAULTS = {
  runs: 10,
  port: 8765,
  target: 0.9,
  /** @type {string[]} */
  bots: [],
  all: false,
  yes: false,
  keepGoing: false,
};
const BOOLEAN_FLAGS = { '--all': 'all', '--yes': 'yes', '--keep-going': 'keepGoing' };

/** @param {string} handle @param {number} run @param {string} [salt] */
export function buildProbe(handle, run, salt = randomBytes(3).toString('hex')) {
  const code = `NC-${handle}-${run}-${salt}`;
  return {
    code,
    message: `Automated reply-capture check. Reply with exactly this code and nothing else: ${code}`,
  };
}

/**
 * @param {{ success: boolean, data?: { reply?: string }, errorCode?: string, message?: string }} result
 * @param {string} code
 * @returns {'captured' | 'mismatch' | 'blocked' | 'timeout' | 'error'}
 */
export function classifyResult(result, code) {
  if (result?.success)
    return String(result.data?.reply || '').includes(code) ? 'captured' : 'mismatch';
  if (/blocked/i.test(String(result?.message || ''))) return 'blocked';
  if (result?.errorCode === 'BOT_RESPONSE_TIMEOUT_005') return 'timeout';
  return 'error';
}

/**
 * @param {Array<{ bot: string, outcome: string, chatUrl: string | null }>} records
 * @param {number} target - required captured ratio
 */
export function summarize(records, target) {
  /** @type {Record<string, { runs: number, captured: number, outcomes: Record<string, number>, chatUrls: string[], pass: boolean }>} */
  const byBot = {};
  for (const r of records) {
    const s = (byBot[r.bot] ??= {
      runs: 0,
      captured: 0,
      outcomes: {},
      chatUrls: [],
      pass: false,
    });
    s.runs += 1;
    if (r.outcome === 'captured') s.captured += 1;
    s.outcomes[r.outcome] = (s.outcomes[r.outcome] || 0) + 1;
    if (r.chatUrl && !s.chatUrls.includes(r.chatUrl)) s.chatUrls.push(r.chatUrl);
  }
  for (const s of Object.values(byBot)) s.pass = s.runs > 0 && s.captured / s.runs >= target;
  return byBot;
}

/**
 * Which bots kept the same canonical chat as the previous report's last URL.
 * @param {Record<string, { chatUrls: string[] }>} previous
 * @param {Record<string, { chatUrls: string[] }>} current
 */
export function compareChats(previous, current) {
  /** @type {Record<string, boolean>} */
  const kept = {};
  for (const [bot, s] of Object.entries(current)) {
    const before = previous?.[bot]?.chatUrls?.at(-1);
    if (before && s.chatUrls.length > 0) kept[bot] = s.chatUrls[0] === before;
  }
  return kept;
}

/** @param {string[]} argv */
export function parseArgs(argv) {
  const opts = { ...DEFAULTS };
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (flag in BOOLEAN_FLAGS) {
      /** @type {any} */ (opts)[BOOLEAN_FLAGS[/** @type {keyof typeof BOOLEAN_FLAGS} */ (flag)]] =
        true;
      i -= 1; // takes no value
    } else if (flag === '--runs') opts.runs = Math.max(1, Number(value) || DEFAULTS.runs);
    else if (flag === '--port') opts.port = Number(value) || DEFAULTS.port;
    else if (flag === '--target') opts.target = Number(value) || DEFAULTS.target;
    else if (flag === '--bots')
      opts.bots = String(value || '')
        .split(',')
        .filter(Boolean);
    else throw new Error(`Unknown option ${flag}`);
  }
  return opts;
}

/**
 * Which bots get probed and how many messages that sends, or why the run must not start.
 * @param {{ bots: string[], all: boolean, yes: boolean, runs: number }} opts
 * @param {Array<{ handle: string, platform: string }>} roster
 * @returns {{ bots: any[], messages: number, error: string | null }}
 */
export function planRun(opts, roster) {
  if (!opts.bots.length && !opts.all) {
    return {
      bots: [],
      messages: 0,
      error:
        'Name the bots to probe with --bots <handle,...> (or --all for every webview bot): ' +
        'each run sends a real message in your AI accounts.',
    };
  }
  const bots = roster.filter((b) =>
    opts.bots.length
      ? opts.bots.includes(b.handle) || opts.bots.includes(b.platform)
      : WEBVIEW_PLATFORMS.includes(b.platform),
  );
  if (bots.length === 0)
    return { bots, messages: 0, error: 'No matching webview bots in the roster' };
  const messages = bots.length * opts.runs;
  if (messages > MAX_UNCONFIRMED_MESSAGES && !opts.yes) {
    return {
      bots,
      messages,
      error:
        `This would send ${messages} messages (${bots.length} bots x ${opts.runs} runs) to your real ` +
        `AI accounts. Lower --runs or narrow --bots, or add --yes to send them.`,
    };
  }
  return { bots, messages, error: null };
}

/**
 * Whether a bot gets no more probes: its last runs all failed, so the rest would only pile
 * messages into a page that is not answering (signed out, rate limited, broken capture).
 * @param {Array<{ outcome: string }>} records - this bot's runs so far
 * @param {{ keepGoing: boolean }} opts
 */
export function shouldStopBot(records, opts) {
  if (opts.keepGoing || records.length < MAX_CONSECUTIVE_FAILURES) return false;
  return records.slice(-MAX_CONSECUTIVE_FAILURES).every((r) => r.outcome !== 'captured');
}

/**
 * True when this module is the script node was started with. Compares real paths, because
 * `process.argv[1]` keeps symlinks (macOS `/tmp`, `/var`) while `import.meta.url` resolves them.
 * @param {string} metaUrl
 * @param {string | undefined} argvPath
 */
export function isEntryPoint(metaUrl, argvPath) {
  if (!argvPath) return false;
  try {
    return realpathSync(argvPath) === realpathSync(fileURLToPath(metaUrl));
  } catch {
    return false;
  }
}

function readToken() {
  if (process.env.NOMAD_DAEMON_TOKEN) return process.env.NOMAD_DAEMON_TOKEN;
  return readFileSync(path.join(homedir(), '.nomad', 'daemon-token'), 'utf8').trim();
}

function latestReport() {
  try {
    const files = readdirSync(REPORT_DIR)
      .filter((f) => f.endsWith('.json'))
      .sort();
    return files.length
      ? JSON.parse(readFileSync(path.join(REPORT_DIR, files.at(-1)), 'utf8'))
      : null;
  } catch {
    return null;
  }
}

/** @param {number} port @param {string} token */
function client(port, token) {
  return async (/** @type {string} */ route, /** @type {unknown} */ body) => {
    const res = await fetch(`http://127.0.0.1:${port}${route}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return res.json();
  };
}

/**
 * @param {ReturnType<typeof client>} api @param {any} bot @param {number} runs
 * @param {{ keepGoing: boolean }} opts
 */
async function probeBot(api, bot, runs, opts) {
  const records = [];
  for (let run = 1; run <= runs; run += 1) {
    const probe = buildProbe(bot.handle, run);
    const started = Date.now();
    const result = await api('/api/bots/messages', {
      to: bot.id,
      message: probe.message,
    });
    const after = await api(`/api/bots/${encodeURIComponent(bot.id)}`);
    const outcome = classifyResult(result, probe.code);
    const record = {
      bot: bot.handle,
      run,
      outcome,
      ms: Date.now() - started,
      state: after?.data?.state ?? null,
      chatUrl: after?.data?.canonicalChat?.url ?? null,
      error: result?.success ? null : `${result?.errorCode}: ${result?.message}`,
    };
    console.log(
      `@${bot.handle} #${run}: ${outcome} (${record.ms} ms)${record.error ? ' ' + record.error : ''}`,
    );
    records.push(record);
    if (run < runs && shouldStopBot(records, opts)) {
      console.log(
        `@${bot.handle}: stopped after ${MAX_CONSECUTIVE_FAILURES} failed runs in a row; ` +
          `${runs - run} probes not sent (--keep-going sends them anyway)`,
      );
      break;
    }
  }
  return records;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const api = client(opts.port, readToken());
  const listed = await api('/api/bots');
  if (!listed?.success)
    throw new Error(`Cannot list bots: ${listed?.message || 'is Studio running?'}`);
  const plan = planRun(opts, listed.data);
  if (plan.error) throw new Error(plan.error);
  const bots = plan.bots;
  console.log(
    `Sending up to ${plan.messages} messages: ${bots.map((b) => `@${b.handle} x${opts.runs}`).join(', ')}`,
  );

  // Platforms run in parallel (separate webviews); runs for one bot stay sequential.
  const records = (await Promise.all(bots.map((b) => probeBot(api, b, opts.runs, opts)))).flat();
  const summary = summarize(records, opts.target);
  const chatKept = compareChats(latestReport()?.summary, summary);

  console.log('\nbot | captured | pass | chats | same chat as last report');
  for (const [bot, s] of Object.entries(summary)) {
    const kept = bot in chatKept ? (chatKept[bot] ? 'yes' : 'NO') : '-';
    console.log(
      `@${bot} | ${s.captured}/${s.runs} | ${s.pass ? 'PASS' : 'FAIL'} | ${s.chatUrls.length} | ${kept}`,
    );
  }

  mkdirSync(REPORT_DIR, { recursive: true });
  const file = path.join(REPORT_DIR, `${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(file, JSON.stringify({ opts, summary, chatKept, records }, null, 2));
  console.log(`\nReport: ${file}`);
  process.exitCode = Object.values(summary).every((s) => s.pass) ? 0 : 1;
}

if (isEntryPoint(import.meta.url, process.argv[1])) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 2;
  });
}
