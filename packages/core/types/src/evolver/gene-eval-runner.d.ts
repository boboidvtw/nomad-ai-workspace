export type GeneEvalStatus = "VERIFIED" | "FAILED" | "UNVERIFIED";
export type NodeTestSummary = {
    total: number;
    pass: number;
    fail: number;
    skipped: number;
    todo: number;
    cancelled: number;
};
export type GeneEvalResult = {
    geneId: string;
    status: GeneEvalStatus;
    /**
     * - true only when node --test executed the file and printed a summary
     */
    ran: boolean;
    evalScript: string | null;
    passed: number | null;
    /**
     * - executed tests (pass + fail); skipped and todo are excluded
     */
    total: number | null;
    skipped: number | null;
    passRate: number | null;
    exitCode: number | null;
    startedAt: string;
    finishedAt: string | null;
    durationMs: number | null;
    /**
     * - why the result is UNVERIFIED or FAILED; null when VERIFIED
     */
    reason: string | null;
    /**
     * - tail of the test output ('' when nothing ran)
     */
    output: string;
};
export type EvalExecResult = {
    stdout: string;
    stderr: string;
    code: number;
    timedOut?: boolean | undefined;
};
export type EvalExec = (bin: string, args: string[], options: {
    cwd: string;
    timeoutMs: number;
}) => Promise<EvalExecResult>;
export const DEFAULT_EVAL_TIMEOUT_MS: 120000;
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
export function parseNodeTestSummary(output: string): NodeTestSummary | null;
/**
 * Resolves a gene's evalScript inside the repo. Only repo-relative *.test.js / .cjs / .mjs files
 * are accepted, so a gene record can never make the runner execute an arbitrary file.
 * @param {unknown} evalScript
 * @param {string} repoRoot
 * @returns {{ ok: true, absPath: string } | { ok: false, reason: string }}
 */
export function resolveEvalScriptPath(evalScript: unknown, repoRoot: string): {
    ok: true;
    absPath: string;
} | {
    ok: false;
    reason: string;
};
/**
 * Executes a gene's eval script and reports what actually happened.
 * @param {{ geneId: string, verification?: { evalScript?: string | null } }} gene
 * @param {{ repoRoot: string, exists?: (p: string) => boolean, exec?: EvalExec, bin?: string, now?: () => Date, timeoutMs?: number }} options
 * @returns {Promise<GeneEvalResult>}
 */
export function runGeneEvalScript(gene: {
    geneId: string;
    verification?: {
        evalScript?: string | null;
    };
}, options: {
    repoRoot: string;
    exists?: (p: string) => boolean;
    exec?: EvalExec;
    bin?: string;
    now?: () => Date;
    timeoutMs?: number;
}): Promise<GeneEvalResult>;
/**
 * Returns the verification record after an eval. A run that produced a summary replaces the
 * status and counts; a run that did not (UNVERIFIED) leaves the previous record untouched.
 * @template {{ status?: string, passRate: number | null, regressionPassed: number | null, regressionTotal: number | null, evaluatedAt?: string | null }} V
 * @param {V} verification
 * @param {GeneEvalResult} result
 * @returns {V}
 */
export function applyGeneEvalResult<V extends {
    status?: string;
    passRate: number | null;
    regressionPassed: number | null;
    regressionTotal: number | null;
    evaluatedAt?: string | null;
}>(verification: V, result: GeneEvalResult): V;
/**
 * One-line, truthful verification label for rendered rules (dynamic_rules.md, Claude rules).
 * @param {{ status?: string, regressionPassed?: number | null, regressionTotal?: number | null, evaluatedAt?: string | null } | undefined} verification
 * @returns {string}
 */
export function describeGeneVerification(verification: {
    status?: string;
    regressionPassed?: number | null;
    regressionTotal?: number | null;
    evaluatedAt?: string | null;
} | undefined): string;
