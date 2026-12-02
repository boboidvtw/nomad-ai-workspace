// 防的是：App 每次啟動建立 EvolverWorkbench({ persistToDisk: true }) 時，用寫死的種子把線上狀態蓋掉
// （gene 的 status／telemetry、dynamic_rules.md 裡其他寫入者的段落），或把沒跑過的驗證數字當成真的寫出去。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EvolverWorkbench, createDefaultGenes } = require('../../index.js');

const REPO_ROOT = path.resolve(__dirname, '../../../..');
const SEED_ID = 'GEN_DOM_LEXICAL_INSERT_005';

function withTmp(fn) {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nomad-evolver-restart-'));
  try {
    return fn(tmpRoot);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

function tmpTargets(tmpRoot) {
  return {
    experienceDbGenesDir: path.join(tmpRoot, 'experience-db', 'genes', 'evolver'),
    claudeRulesFile: path.join(tmpRoot, 'claude', 'rules', 'common', 'evolver-genes.md'),
    claudeHooksFile: path.join(tmpRoot, 'claude', 'hooks', 'evolver-guard-rules.json'),
    claudeRepoDir: '',
    geminiDynamicRulesFile: path.join(tmpRoot, 'gemini', 'coding', 'dynamic_rules.md'),
  };
}

function readGeneJson(targets, geneId) {
  return JSON.parse(
    fs.readFileSync(path.join(targets.experienceDbGenesDir, `${geneId}.json`), 'utf8'),
  );
}

test('restart: approved status and grown telemetry on disk survive a new persistToDisk workbench', () => {
  withTmp((tmpRoot) => {
    const targets = tmpTargets(tmpRoot);
    const first = new EvolverWorkbench({ persistToDisk: true, targetPaths: targets });
    assert.strictEqual(first.approveGene(SEED_ID).success, true);

    // Another writer (telemetry collector) bumps the counters on disk between runs.
    const onDisk = readGeneJson(targets, SEED_ID);
    onDisk.telemetry.hit_count = 4;
    fs.writeFileSync(
      path.join(targets.experienceDbGenesDir, `${SEED_ID}.json`),
      JSON.stringify(onDisk, null, 2),
    );

    new EvolverWorkbench({ persistToDisk: true, targetPaths: targets });

    const after = readGeneJson(targets, SEED_ID);
    assert.strictEqual(after.status, 'ACTIVE');
    assert.strictEqual(after.telemetry.hit_count, 4);
    const hooks = JSON.parse(fs.readFileSync(targets.claudeHooksFile, 'utf8'));
    assert.ok(hooks.activeGuards.some((g) => g.geneId === SEED_ID));
    assert.match(fs.readFileSync(targets.claudeRulesFile, 'utf8'), /webview-automation/);
  });
});

test('restart: dynamic_rules.md keeps sections and in-block notes written by other tools', () => {
  withTmp((tmpRoot) => {
    const targets = tmpTargets(tmpRoot);
    fs.mkdirSync(path.dirname(targets.geminiDynamicRulesFile), { recursive: true });
    const existing = [
      '# Dynamic Knowledge',
      '',
      '## Design Patterns',
      '- Hand-written pattern',
      '',
      '<!-- BEGIN_NOMAD_EVOLVER_GENES -->',
      '## Genes',
      '',
      '### Cost hierarchy written by knowledge_injection.py',
      '- SKILL > SCRIPT',
      '',
      '<!-- [MacStudio-gemini-config] Auto-Compiled Gene: GEN_UI_WEBVIEW_THROTTLE_002 -->',
      '- **[GEN_UI_WEBVIEW_THROTTLE_002 | electron-runtime]**: stale directive',
      '  - *Auto-Trigger Route*: extra note from another writer',
      '<!-- END_NOMAD_EVOLVER_GENES -->',
      '',
      '## Trailing section',
      '- keep me',
      '',
    ].join('\n');
    fs.writeFileSync(targets.geminiDynamicRulesFile, existing);

    new EvolverWorkbench({ persistToDisk: true, targetPaths: targets });

    const out = fs.readFileSync(targets.geminiDynamicRulesFile, 'utf8');
    for (const kept of [
      '- Hand-written pattern',
      '### Cost hierarchy written by knowledge_injection.py',
      '- SKILL > SCRIPT',
      '  - *Auto-Trigger Route*: extra note from another writer',
      '## Trailing section',
      '- keep me',
    ]) {
      assert.ok(out.includes(kept), `lost: ${kept}`);
    }
    assert.ok(!out.includes('stale directive'), 'gene entry should be regenerated');
    assert.match(out, /GEN_GIT_GUARD_HOOK_SPLIT_003 \| shell-governance/);
    // The note stays attached to its own gene entry.
    const webviewIdx = out.indexOf('[GEN_UI_WEBVIEW_THROTTLE_002 |');
    const noteIdx = out.indexOf('Auto-Trigger Route');
    const nextMarker = out.indexOf('<!--', webviewIdx);
    assert.ok(noteIdx > webviewIdx && noteIdx < nextMarker);
  });
});

test('seeds: verification never claims a pass rate that no eval produced', () => {
  for (const gene of createDefaultGenes()) {
    const v = gene.verification;
    if (v.evalScript) {
      assert.ok(
        fs.existsSync(path.join(REPO_ROOT, v.evalScript)),
        `${gene.geneId}: evalScript ${v.evalScript} does not exist`,
      );
    }
    assert.strictEqual(v.status, 'UNVERIFIED', `${gene.geneId} should be UNVERIFIED`);
    assert.strictEqual(v.passRate, null);
    assert.strictEqual(v.regressionPassed, null);
    assert.strictEqual(v.regressionTotal, null);

    const json = gene.compiledTargets.experienceDbJson;
    assert.strictEqual(json.verification.status, 'UNVERIFIED');
    assert.strictEqual(json.verification.pass_rate, null);
    assert.strictEqual(json.verification.regression_passed, null);
    assert.strictEqual(json.verification.regression_total, null);
    assert.doesNotMatch(gene.compiledTargets.experienceDbYaml, /pass_rate: 1/);
  }
});

test('synthesized candidates: no passRate input means UNVERIFIED, not a 100% pass', () => {
  const wb = new EvolverWorkbench();
  const res = wb.synthesizeCandidateGene({
    domain: 'runtime-safety',
    triggerSymptom: 'Process exits before flushing logs',
    ruleDirective: 'Await the log flush before calling process.exit.',
  });
  assert.strictEqual(res.success, true);
  const v = res.data.gene.verification;
  assert.strictEqual(v.status, 'UNVERIFIED');
  assert.strictEqual(v.evalScript, null);
  assert.strictEqual(v.passRate, null);
  assert.strictEqual(v.regressionPassed, null);
  assert.strictEqual(v.regressionTotal, null);
  assert.strictEqual(res.data.sandboxVerification.passRate, null);
  assert.strictEqual(res.data.gene.compiledTargets.experienceDbJson.verification.pass_rate, null);
});

test('synthesized candidates: a reported passRate below 1.0 is still rejected', () => {
  const wb = new EvolverWorkbench();
  const res = wb.synthesizeCandidateGene({
    triggerSymptom: 'Flaky selector',
    ruleDirective: 'Wait for the element to be visible before clicking.',
    passRate: 0.9,
  });
  assert.strictEqual(res.success, false);
});
