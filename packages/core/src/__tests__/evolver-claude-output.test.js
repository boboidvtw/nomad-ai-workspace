// 防的是：Claude 常駐規則檔 evolver-genes.md 出現使用者已否決的成本階層，或宣稱有其實不存在的 PreToolUse hook 防護。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  compileGeneToThreeRepos,
  renderClaudeRulesMarkdown,
  hasClaudeGuardHook,
  EvolverWorkbench,
} = require('../../index.js');

const GENE = Object.freeze({
  geneId: 'GEN_TEST_GUARD_001',
  domain: 'unit-test',
  status: 'ACTIVE',
  triggerSymptom: 'Command failed with error X',
  ruleDirective: 'Always run preflight check before executing X.',
  hookGuard: { targetTool: 'run_command', matchRegex: 'exec_x', action: 'WARN_AND_INJECT_HINT' },
});

function withTmp(fn) {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nomad-evolver-claude-'));
  try {
    return fn(tmpRoot);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

function writeSettings(file, hooks) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ hooks }), 'utf8');
}

test('compileGeneToThreeRepos omits the PreToolUse Guard line unless a Claude guard hook is active', () => {
  const plain = compileGeneToThreeRepos(GENE);
  assert.strictEqual(plain.success, true);
  assert.doesNotMatch(plain.data.claudeConfigPatch, /PreToolUse Guard/);
  assert.match(plain.data.claudeConfigPatch, /Always run preflight check before executing X\./);

  const guarded = compileGeneToThreeRepos(GENE, { claudeGuardHookActive: true });
  assert.match(
    guarded.data.claudeConfigPatch,
    /\*PreToolUse Guard\*: `run_command` matching `\/exec_x\/` -> `WARN_AND_INJECT_HINT`/,
  );
});

test('renderClaudeRulesMarkdown never emits the Harness² cost hierarchy', () => {
  const md = renderClaudeRulesMarkdown([GENE]);
  assert.doesNotMatch(md, /成本階層|Cost Hierarchy|SKILL > SCRIPT/);
  assert.match(md, /## 🛡️ Active Harness Genes \(1\)/);
  assert.match(md, /GEN_TEST_GUARD_001/);
});

test('renderClaudeRulesMarkdown with no active genes says so', () => {
  const md = renderClaudeRulesMarkdown([]);
  assert.match(md, /## 🛡️ Active Harness Genes \(0\)/);
  assert.match(md, /目前尚無啟用中的自動演化基因/);
});

test('hasClaudeGuardHook is true only when a settings hook command consumes evolver-guard-rules', () => {
  withTmp((tmpRoot) => {
    const settings = path.join(tmpRoot, 'settings.json');
    assert.strictEqual(hasClaudeGuardHook(settings), false, 'missing file');

    writeSettings(settings, {
      PreToolUse: [
        {
          matcher: 'Bash',
          hooks: [{ type: 'command', command: 'bash "$HOME/.claude/hooks/guard-bash.sh"' }],
        },
      ],
    });
    assert.strictEqual(hasClaudeGuardHook(settings), false, 'unrelated hook only');

    writeSettings(settings, {
      PreToolUse: [
        {
          matcher: 'Bash|Edit',
          hooks: [{ type: 'command', command: 'node "$HOME/.claude/hooks/evolver-guard.js"' }],
        },
      ],
    });
    assert.strictEqual(hasClaudeGuardHook(settings), true, 'evolver guard hook present');

    fs.writeFileSync(settings, '{ not json', 'utf8');
    assert.strictEqual(hasClaudeGuardHook(settings), false, 'malformed settings');
  });
});

test('persisted sync writes a Claude rules file without hierarchy or guard claims when no guard hook is installed', () => {
  withTmp((tmpRoot) => {
    const targetPaths = {
      experienceDbGenesDir: path.join(tmpRoot, 'experience-db', 'genes', 'evolver'),
      claudeRulesFile: path.join(tmpRoot, '.claude', 'rules', 'common', 'evolver-genes.md'),
      claudeHooksFile: path.join(tmpRoot, '.claude', 'hooks', 'evolver-guard-rules.json'),
      claudeSettingsFile: path.join(tmpRoot, '.claude', 'settings.json'),
      claudeRepoDir: '',
      geminiDynamicRulesFile: path.join(tmpRoot, '.gemini', 'memory', 'coding', 'dynamic_rules.md'),
    };
    writeSettings(targetPaths.claudeSettingsFile, {});

    const wb = new EvolverWorkbench({ persistToDisk: true, targetPaths });
    assert.strictEqual(wb.approveGene('GEN_DOM_LEXICAL_INSERT_005').success, true);

    const claudeMd = fs.readFileSync(targetPaths.claudeRulesFile, 'utf8');
    assert.match(claudeMd, /GEN_DOM_LEXICAL_INSERT_005/);
    assert.doesNotMatch(claudeMd, /PreToolUse Guard/);
    assert.doesNotMatch(claudeMd, /成本階層|Cost Hierarchy/);
  });
});
