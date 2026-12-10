/**
 * Nomad Evolver - Gene Eval Runner
 *
 * An eval for a gene is its `verification.evalScript`: a repo-relative node:test file that
 * exercises what the gene claims (its directive, its hook regex, or the code it protects).
 * The runner executes that file with `node --test` and reads node's own summary. That is the
 * only way a gene becomes VERIFIED (every executed test passed) or FAILED (any test failed or the
 * run exited non-zero). Anything that did not produce a real summary - no evalScript, a path
 * outside the repo, a file that is not on disk (packaged app), a crash before the summary, a
 * timeout - is reported as UNVERIFIED with null counts and a reason, and never overwrites an
 * earlier measured result. No model is involved: eval cases are deterministic test files.
 */

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const DEFAULT_EVAL_TIMEOUT_MS = 120_000;
const EVAL_SCRIPT_PATTERN = /\.test\.(c|m)?js$/;
const OUTPUT_TAIL_CHARS = 4000;

/**
 * @typedef {'VERIFIED' | 'FAILED' | 'UNVERIFIED'} GeneEvalStatus
 */

/**
 * @typedef {Object} NodeTestSummary
 * @property {number} total
 * @property {number} pass
 * @property {number} fail
 * @property {number} skipped
 * @property {number} todo
 * @property {number} cancelled
 */

/**
 * @typedef {Object} GeneEvalResult
 * @property {string} geneId
 * @property {GeneEvalStatus} status
 * @property {boolean} ran - true only when node --test executed the file and printed a summary
 * @property {string | null} evalScript
 * @property {number | null} passed
 * @property {number | null} total - executed tests (pass + fail); skipped and todo are excluded
 * @property {number | null} skipped
 * @property {number | null} passRate
 * @property {number | null} exitCode
 * @property {string} startedAt
 * @property {string | null} finishedAt
 * @property {number | null} durationMs
 * @property {string | null} reason - why the result is UNVERIFIED or FAILED; null when VERIFIED
 * @property {string} output - tail of the test output ('' when nothing ran)
 */

/**
 * @typedef {Object} EvalExecResult
 * @property {string} stdout
 * @property {string} stderr
 * @property {number} code
 * @property {boolean} [timedOut]
 */

/**
 * @callback EvalExec
 * @param {string} bin
 * @param {string[]} args
 * @param {{ cwd: string, timeoutMs: number }} options
 * @returns {Promise<EvalExecResult>}
 */

/**
 * Reads the counts from the summary node --test prints at the end of a run. The spec reporter
 * prefixes them with "ℹ"; the TAP reporter (the default when stdout is not a TTY on Node 22,
 * which is what Electron 45 and CI run) prefixes them with "#".
 * @param {string} output
 * @returns {NodeTestSummary | null}
 */
function parseNodeTestSummary(output) {
  const read = (/** @type {string} */ label) => {
    const m = String(output || '').match(new RegExp(`^(?:ℹ|#) ${label} (\\d+)$`, 'm'));
    return m ? Number(m[1]) : null;
  };
  const total = read('tests');
  const pass = read('pass');
  const fail = read('fail');
  if (total === null || pass === null || fail === null) return null;
  return {
    total,
    pass,
    fail,
    skipped: read('skipped') ?? 0,
    todo: read('todo') ?? 0,
    cancelled: read('cancelled') ?? 0,
  };
}

/**
 * Resolves a gene's evalScript inside the repo. Only repo-relative *.test.js / .cjs / .mjs files
 * are accepted, so a gene record can never make the runner execute an arbitrary file.
 * @param {unknown} evalScript
 * @param {string} repoRoot
 * @returns {{ ok: true, absPath: string } | { ok: false, reason: string }}
 */
function resolveEvalScriptPath(evalScript, repoRoot) {
  if (typeof evalScript !== 'string' || evalScript.trim() === '') {
    return { ok: false, reason: 'gene has no evalScript' };
  }
  if (path.isAbsolute(evalScript)) {
    return { ok: false, reason: `evalScript must be repo-relative: ${evalScript}` };
  }
  if (!EVAL_SCRIPT_PATTERN.test(evalScript)) {
    return { ok: false, reason: `evalScript must be a *.test.js file: ${evalScript}` };
  }
  const root = path.resolve(repoRoot);
  const absPath = path.resolve(root, evalScript);
  if (absPath !== root && !absPath.startsWith(root + path.sep)) {
    return { ok: false, reason: `evalScript points outside the repo: ${evalScript}` };
  }
  return { ok: true, absPath };
}

/**
 * The eval runs as its own top-level node --test process: NODE_TEST_CONTEXT is dropped, or a
 * runner started from inside a test (or the desktop test suite) would skip the file silently.
 * @returns {NodeJS.ProcessEnv}
 */
function evalEnv() {
  /** @type {NodeJS.ProcessEnv} */
  const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

/** @type {EvalExec} */
function defaultExec(bin, args, { cwd, timeoutMs }) {
  return new Promise((resolve) => {
    execFile(
      bin,
      args,
      {
        cwd,
        env: evalEnv(),
        timeout: timeoutMs,
        maxBuffer: 16 * 1024 * 1024,
      },
      (error, stdout, stderr) => {
        const timedOut = Boolean(error && /** @type {any} */ (error).killed);
        const code = error ? (typeof error.code === 'number' ? error.code : 1) : 0;
        resolve({ stdout: String(stdout || ''), stderr: String(stderr || ''), code, timedOut });
      },
    );
  });
}

/**
 * Executes a gene's eval script and reports what actually happened.
 * @param {{ geneId: string, verification?: { evalScript?: string | null } }} gene
 * @param {{ repoRoot: string, exists?: (p: string) => boolean, exec?: EvalExec, bin?: string, now?: () => Date, timeoutMs?: number }} options
 * @returns {Promise<GeneEvalResult>}
 */
async function runGeneEvalScript(gene, options) {
  const now = options.now || (() => new Date());
  const exists = options.exists || fs.existsSync;
  const exec = options.exec || defaultExec;
  const bin = options.bin || process.execPath;
  const timeoutMs = options.timeoutMs ?? DEFAULT_EVAL_TIMEOUT_MS;
  const evalScript = gene?.verification?.evalScript ?? null;
  const started = now();

  /**
   * @param {string} reason
   * @param {Partial<GeneEvalResult>} [extra]
   * @returns {GeneEvalResult}
   */
  const unverified = (reason, extra = {}) => ({
    geneId: gene?.geneId,
    status: 'UNVERIFIED',
    ran: false,
    evalScript,
    passed: null,
    total: null,
    skipped: null,
    passRate: null,
    exitCode: null,
    startedAt: started.toISOString(),
    finishedAt: null,
    durationMs: null,
    reason,
    output: '',
    ...extra,
  });

  const resolved = resolveEvalScriptPath(evalScript, options.repoRoot);
  if (!resolved.ok) return unverified(resolved.reason);
  if (!exists(resolved.absPath)) {
    return unverified(
      `eval script not found: ${evalScript} (a packaged app does not ship test files)`,
    );
  }

  const res = await exec(bin, ['--test', resolved.absPath], {
    cwd: path.resolve(options.repoRoot),
    timeoutMs,
  });
  const finished = now();
  const output = (res.stdout + res.stderr).slice(-OUTPUT_TAIL_CHARS);
  const timing = {
    exitCode: res.code,
    finishedAt: finished.toISOString(),
    durationMs: finished.getTime() - started.getTime(),
    output,
  };

  if (res.timedOut) return unverified(`eval timed out after ${timeoutMs} ms`, timing);
  const summary = parseNodeTestSummary(res.stdout);
  if (!summary) return unverified('node --test printed no summary', timing);
  const executed = summary.pass + summary.fail;
  if (executed === 0) return unverified('eval script ran no tests', timing);

  const failed = summary.fail > 0 || res.code !== 0;
  return {
    geneId: gene.geneId,
    status: failed ? 'FAILED' : 'VERIFIED',
    ran: true,
    evalScript,
    passed: summary.pass,
    total: executed,
    skipped: summary.skipped,
    passRate: summary.pass / executed,
    startedAt: started.toISOString(),
    reason: failed
      ? summary.fail > 0
        ? `${summary.fail} of ${executed} tests failed`
        : `node --test exited with code ${res.code}`
      : null,
    ...timing,
  };
}

/**
 * Returns the verification record after an eval. A run that produced a summary replaces the
 * status and counts; a run that did not (UNVERIFIED) leaves the previous record untouched.
 * @template {{ status?: string, passRate: number | null, regressionPassed: number | null, regressionTotal: number | null, evaluatedAt?: string | null }} V
 * @param {V} verification
 * @param {GeneEvalResult} result
 * @returns {V}
 */
function applyGeneEvalResult(verification, result) {
  if (!result || !result.ran) return verification;
  return {
    ...verification,
    status: result.status,
    passRate: result.passRate,
    regressionPassed: result.passed,
    regressionTotal: result.total,
    evaluatedAt: result.finishedAt,
  };
}

/**
 * One-line, truthful verification label for rendered rules (dynamic_rules.md, Claude rules).
 * @param {{ status?: string, regressionPassed?: number | null, regressionTotal?: number | null, evaluatedAt?: string | null } | undefined} verification
 * @returns {string}
 */
function describeGeneVerification(verification) {
  const status = verification?.status;
  const passed = verification?.regressionPassed;
  const total = verification?.regressionTotal;
  const measured = typeof passed === 'number' && typeof total === 'number';
  const date = verification?.evaluatedAt
    ? `，${String(verification.evaluatedAt).slice(0, 10)}`
    : '';
  if (status === 'VERIFIED' && measured) return `已驗證 ${passed}/${total}${date}`;
  if (status === 'FAILED' && measured) return `驗證失敗 ${passed}/${total}${date}`;
  return '未驗證';
}

module.exports = {
  DEFAULT_EVAL_TIMEOUT_MS,
  parseNodeTestSummary,
  resolveEvalScriptPath,
  runGeneEvalScript,
  applyGeneEvalResult,
  describeGeneVerification,
};
