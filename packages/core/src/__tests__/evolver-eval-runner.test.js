// 防的是：Evolver 又把沒跑過的評測寫成通過。一個基因只有在它的 evalScript 真的被 node --test 執行、
// 而且印出 node 自己的 summary 時，才能變成 VERIFIED / FAILED；其他情況一律 UNVERIFIED 並保留原本的紀錄。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  parseNodeTestSummary,
  resolveEvalScriptPath,
  runGeneEvalScript,
  applyGeneEvalResult,
  describeGeneVerification,
} = require('../evolver/gene-eval-runner.js');
const {
  EvolverWorkbench,
  createDefaultGenes,
  compileGeneToThreeRepos,
} = require('../evolver/evolver-workbench.js');

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');
// Literal node --test summary tails.
const GREEN = 'ℹ tests 12\nℹ suites 0\nℹ pass 12\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\n';
const RED = 'ℹ tests 12\nℹ pass 10\nℹ fail 2\nℹ cancelled 0\nℹ skipped 0\n';
const SKIPPED = 'ℹ tests 5\nℹ pass 3\nℹ fail 0\nℹ cancelled 0\nℹ skipped 2\nℹ todo 0\n';

function fakeClock() {
  let t = Date.parse('2026-12-10T01:00:00.000Z');
  return () => {
    const d = new Date(t);
    t += 1500;
    return d;
  };
}

/** @param {string | null} evalScript @param {Record<string, any>} [extra] */
function makeGene(evalScript, extra = {}) {
  return {
    geneId: 'GEN_TEST_EVAL_001',
    title: '測試基因',
    domain: 'general',
    sourceEngine: 'test',
    createdAt: '2026-12-10T00:00:00+08:00',
    triggerSymptom: '測試徵兆',
    mutationType: /** @type {const} */ ('RULE'),
    status: /** @type {any} */ ('ACTIVE'),
    ruleDirective: '測試規則',
    hookGuard: { targetTool: 'run_command', matchRegex: 'x', action: 'WARN_AND_INJECT_HINT' },
    verification: {
      status: /** @type {any} */ ('UNVERIFIED'),
      evalScript,
      passRate: null,
      regressionPassed: null,
      regressionTotal: null,
      tokenDelta: 10,
    },
    telemetry: { hitCount: 1, savedErrors: 1, distilledToWeights: false },
    ...extra,
  };
}

const SCRIPT = 'packages/core/src/__tests__/fake-gene.test.js';
const neverExec = async () => {
  throw new Error('exec must not be called');
};
/** @param {{ stdout: string, code: number, timedOut?: boolean }} r */
const execReturning = (r) => async () => ({ stderr: '', ...r });

test('gene eval: parseNodeTestSummary reads node --test counts', () => {
  assert.deepStrictEqual(parseNodeTestSummary(GREEN), {
    total: 12,
    pass: 12,
    fail: 0,
    skipped: 0,
    todo: 0,
    cancelled: 0,
  });
  assert.strictEqual(parseNodeTestSummary('SyntaxError: Unexpected token'), null);
  // TAP reporter tail (Node 22 default when stdout is not a TTY, e.g. Electron 45 and CI).
  assert.deepStrictEqual(
    parseNodeTestSummary(
      '# tests 3\n# suites 0\n# pass 2\n# fail 1\n# cancelled 0\n# skipped 0\n# todo 0\n',
    ),
    { total: 3, pass: 2, fail: 1, skipped: 0, todo: 0, cancelled: 0 },
  );
});

test('gene eval: only repo-relative *.test.js paths inside the repo are runnable', () => {
  assert.strictEqual(resolveEvalScriptPath(SCRIPT, '/repo').ok, true);
  for (const bad of [null, '', '/etc/passwd.test.js', '../outside.test.js', 'scripts/x.sh']) {
    const res = resolveEvalScriptPath(bad, '/repo');
    assert.strictEqual(res.ok, false, String(bad));
  }
});

test('gene eval: no evalScript, an unsafe path or a missing file stay UNVERIFIED without running', async () => {
  for (const [evalScript, exists, reason] of [
    [null, () => true, /no evalScript/],
    ['../../etc/x.test.js', () => true, /outside the repo/],
    [SCRIPT, () => false, /not found/],
  ]) {
    const r = await runGeneEvalScript(makeGene(/** @type {any} */ (evalScript)), {
      repoRoot: '/repo',
      exists: /** @type {any} */ (exists),
      exec: neverExec,
    });
    assert.strictEqual(r.status, 'UNVERIFIED');
    assert.strictEqual(r.ran, false);
    assert.strictEqual(r.passRate, null);
    assert.strictEqual(r.total, null);
    assert.match(String(r.reason), /** @type {RegExp} */ (reason));
  }
});

test('gene eval: a green run is VERIFIED with real counts and timestamps', async () => {
  /** @type {any[]} */
  const calls = [];
  const r = await runGeneEvalScript(makeGene(SCRIPT), {
    repoRoot: '/repo',
    exists: () => true,
    now: fakeClock(),
    bin: '/usr/bin/node',
    exec: async (bin, args, opts) => {
      calls.push({ bin, args, opts });
      return { stdout: GREEN, stderr: '', code: 0 };
    },
  });
  assert.strictEqual(r.status, 'VERIFIED');
  assert.strictEqual(r.ran, true);
  assert.deepStrictEqual([r.passed, r.total, r.passRate], [12, 12, 1]);
  assert.strictEqual(r.startedAt, '2026-12-10T01:00:00.000Z');
  assert.strictEqual(r.finishedAt, '2026-12-10T01:00:01.500Z');
  assert.strictEqual(r.durationMs, 1500);
  assert.strictEqual(r.reason, null);
  assert.strictEqual(calls[0].bin, '/usr/bin/node');
  assert.deepStrictEqual(calls[0].args, ['--test', path.resolve('/repo', SCRIPT)]);
  assert.strictEqual(calls[0].opts.cwd, path.resolve('/repo'));
});

test('gene eval: failing tests or a non-zero exit are FAILED', async () => {
  const red = await runGeneEvalScript(makeGene(SCRIPT), {
    repoRoot: '/repo',
    exists: () => true,
    exec: execReturning({ stdout: RED, code: 1 }),
  });
  assert.strictEqual(red.status, 'FAILED');
  assert.deepStrictEqual([red.passed, red.total], [10, 12]);
  assert.strictEqual(red.passRate, 10 / 12);
  assert.match(String(red.reason), /2 of 12 tests failed/);

  const exit = await runGeneEvalScript(makeGene(SCRIPT), {
    repoRoot: '/repo',
    exists: () => true,
    exec: execReturning({ stdout: GREEN, code: 1 }),
  });
  assert.strictEqual(exit.status, 'FAILED');
  assert.match(String(exit.reason), /exited with code 1/);
});

test('gene eval: no summary, a timeout or zero executed tests are UNVERIFIED, not a result', async () => {
  for (const [res, reason] of [
    [{ stdout: 'crashed', code: 1 }, /no summary/],
    [{ stdout: GREEN, code: 1, timedOut: true }, /timed out/],
    [{ stdout: 'ℹ tests 0\nℹ pass 0\nℹ fail 0\n', code: 0 }, /ran no tests/],
  ]) {
    const r = await runGeneEvalScript(makeGene(SCRIPT), {
      repoRoot: '/repo',
      exists: () => true,
      exec: execReturning(/** @type {any} */ (res)),
    });
    assert.strictEqual(r.status, 'UNVERIFIED');
    assert.strictEqual(r.ran, false);
    assert.strictEqual(r.passed, null);
    assert.match(String(r.reason), /** @type {RegExp} */ (reason));
  }
});

test('gene eval: skipped tests are not counted as executed', async () => {
  const r = await runGeneEvalScript(makeGene(SCRIPT), {
    repoRoot: '/repo',
    exists: () => true,
    exec: execReturning({ stdout: SKIPPED, code: 0 }),
  });
  assert.strictEqual(r.status, 'VERIFIED');
  assert.deepStrictEqual([r.passed, r.total, r.skipped], [3, 3, 2]);
});

test('gene eval: an UNVERIFIED result never overwrites an earlier measured record', async () => {
  const measured = {
    ...makeGene(SCRIPT).verification,
    status: /** @type {any} */ ('VERIFIED'),
    passRate: 1,
    regressionPassed: 4,
    regressionTotal: 4,
    evaluatedAt: '2026-12-09T00:00:00.000Z',
  };
  const notRun = await runGeneEvalScript(makeGene(SCRIPT), {
    repoRoot: '/repo',
    exists: () => false,
    exec: neverExec,
  });
  assert.strictEqual(applyGeneEvalResult(measured, notRun), measured);
});

test('gene eval: verification labels say what was measured', () => {
  assert.strictEqual(describeGeneVerification(undefined), '未驗證');
  assert.strictEqual(describeGeneVerification({ status: 'VERIFIED' }), '未驗證');
  assert.strictEqual(
    describeGeneVerification({
      status: 'VERIFIED',
      regressionPassed: 12,
      regressionTotal: 12,
      evaluatedAt: '2026-12-10T01:00:01.500Z',
    }),
    '已驗證 12/12，2026-12-10',
  );
  assert.strictEqual(
    describeGeneVerification({ status: 'FAILED', regressionPassed: 10, regressionTotal: 12 }),
    '驗證失敗 10/12',
  );
  const compiled = compileGeneToThreeRepos(makeGene(null));
  assert.ok(compiled.success);
  assert.match(compiled.data.geminiConfigPatch, /\*\(驗證: 未驗證\)\*/);
  assert.match(compiled.data.claudeConfigPatch, /\*\(驗證: 未驗證\)\*/);
});

/** @param {string} root */
function tmpPaths(root) {
  return {
    experienceDbGenesDir: path.join(root, 'genes'),
    claudeRulesFile: path.join(root, '.claude', 'rules', 'common', 'evolver-genes.md'),
    claudeHooksFile: path.join(root, '.claude', 'hooks', 'evolver-guard-rules.json'),
    claudeRepoDir: '',
    geminiDynamicRulesFile: path.join(root, 'dynamic_rules.md'),
  };
}

test('gene eval: a recorded run reaches experience-db, dynamic_rules.md and survives a restart', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'evolver-eval-'));
  try {
    const targetPaths = tmpPaths(root);
    const wb = new EvolverWorkbench({
      persistToDisk: true,
      targetPaths,
      initialGenes: [makeGene(SCRIPT)],
      repoRoot: '/repo',
    });
    assert.match(fs.readFileSync(targetPaths.geminiDynamicRulesFile, 'utf8'), /驗證: 未驗證/);

    const res = await wb.runGeneEval('GEN_TEST_EVAL_001', {
      exists: () => true,
      now: fakeClock(),
      exec: execReturning({ stdout: GREEN, code: 0 }),
    });
    assert.ok(res.success);
    assert.strictEqual(res.data.evalResult.status, 'VERIFIED');
    assert.ok(res.data.filesystemSync);

    const rules = fs.readFileSync(targetPaths.geminiDynamicRulesFile, 'utf8');
    assert.match(rules, /驗證: 已驗證 12\/12，2026-12-10/);
    const json = JSON.parse(
      fs.readFileSync(
        path.join(targetPaths.experienceDbGenesDir, 'GEN_TEST_EVAL_001.json'),
        'utf8',
      ),
    );
    assert.deepStrictEqual(json.verification, {
      status: 'VERIFIED',
      eval_script: SCRIPT,
      pass_rate: 1,
      regression_passed: 12,
      regression_total: 12,
      evaluated_at: '2026-12-10T01:00:01.500Z',
      token_delta: 10,
    });

    const restarted = new EvolverWorkbench({ persistToDisk: true, targetPaths, initialGenes: [] });
    const v = restarted.genes.find((g) => g.geneId === 'GEN_TEST_EVAL_001')?.verification;
    assert.strictEqual(v?.status, 'VERIFIED');
    assert.strictEqual(v?.regressionPassed, 12);
    assert.strictEqual(v?.evaluatedAt, '2026-12-10T01:00:01.500Z');
    assert.match(fs.readFileSync(targetPaths.geminiDynamicRulesFile, 'utf8'), /已驗證 12\/12/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('gene eval: a FAILED gene cannot be approved; a failed sync is not attempted when nothing ran', async () => {
  const wb = new EvolverWorkbench({
    initialGenes: [makeGene(SCRIPT, { status: 'PENDING_APPROVAL' })],
    repoRoot: '/repo',
  });
  const res = await wb.runGeneEval('GEN_TEST_EVAL_001', {
    exists: () => true,
    exec: execReturning({ stdout: RED, code: 1 }),
  });
  assert.ok(res.success);
  assert.strictEqual(res.data.gene.verification.status, 'FAILED');
  const approve = wb.approveGene('GEN_TEST_EVAL_001');
  assert.strictEqual(approve.success, false);
  assert.match(JSON.stringify(approve), /EVOLVER_SANDBOX_GATE_FAILED_003/);
  assert.strictEqual(wb.genes[0].status, 'PENDING_APPROVAL');

  const missing = await wb.runGeneEval('GEN_NOPE_999');
  assert.strictEqual(missing.success, false);
});

test('gene eval: runGeneEvals defaults to genes that have an evalScript', async () => {
  const wb = new EvolverWorkbench({
    initialGenes: [makeGene(SCRIPT), makeGene(null, { geneId: 'GEN_TEST_NO_EVAL_002' })],
    repoRoot: '/repo',
  });
  const res = await wb.runGeneEvals(undefined, {
    exists: () => true,
    exec: execReturning({ stdout: GREEN, code: 0 }),
  });
  assert.ok(res.success);
  assert.deepStrictEqual(
    res.data.results.map((r) => r.geneId),
    ['GEN_TEST_EVAL_001'],
  );
  assert.strictEqual(wb.genes[1].verification.status, 'UNVERIFIED');
});

test('gene eval (end to end): the Playwright seed gene eval really runs and passes', async () => {
  const seed = createDefaultGenes().find((g) => g.geneId === 'GEN_UI_PLAYWRIGHT_LABEL_001');
  assert.ok(seed?.verification.evalScript);
  assert.ok(fs.existsSync(path.join(REPO_ROOT, seed.verification.evalScript)));
  const wb = new EvolverWorkbench({ initialGenes: [seed], repoRoot: REPO_ROOT });
  const res = await wb.runGeneEval('GEN_UI_PLAYWRIGHT_LABEL_001');
  assert.ok(res.success);
  const r = res.data.evalResult;
  assert.strictEqual(r.status, 'VERIFIED', r.output);
  assert.ok(Number(r.total) >= 2);
  assert.strictEqual(r.passed, r.total);
  assert.strictEqual(res.data.gene.verification.status, 'VERIFIED');
});
