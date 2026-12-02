// 防的是：只在特定領域有用的 gene 被塞進每個 session 都載入的 rules/common，或按需檔案留下已撤銷的 gene、寫到真實 HOME。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  resolveGeneScope,
  resolveEvolverPaths,
  renderClaudeRulesBundle,
  compileGeneToThreeRepos,
  EvolverWorkbench,
} = require('../../index.js');

const SHELL_GENE = Object.freeze({
  geneId: 'GEN_SHELL_001',
  title: 'Shell 拆分協定',
  domain: 'shell-governance',
  status: 'ACTIVE',
  ruleDirective: 'Split test -f and git push into separate commands.',
});
const EDITOR_GENE = Object.freeze({
  geneId: 'GEN_EDITOR_001',
  title: 'Lexical 注入協定',
  domain: 'webview-automation',
  status: 'ACTIVE',
  ruleDirective: 'Focus the Lexical editor before insertText.',
});

function withTmp(fn) {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nomad-evolver-scope-'));
  try {
    return fn(tmpRoot);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

test('resolveGeneScope: explicit scope wins, general/shell-governance default to always, other domains on demand', () => {
  assert.strictEqual(resolveGeneScope(SHELL_GENE), 'always');
  assert.strictEqual(resolveGeneScope({ domain: 'general' }), 'always');
  assert.strictEqual(resolveGeneScope({}), 'always');
  assert.strictEqual(resolveGeneScope(EDITOR_GENE), 'on_demand');
  assert.strictEqual(resolveGeneScope({ ...EDITOR_GENE, scope: 'always' }), 'always');
  assert.strictEqual(resolveGeneScope({ ...SHELL_GENE, scope: 'on_demand' }), 'on_demand');
});

test('compileGeneToThreeRepos persists the resolved scope in experience-db JSON and YAML', () => {
  const res = compileGeneToThreeRepos(EDITOR_GENE);
  assert.strictEqual(res.data.experienceDbJson.scope, 'on_demand');
  assert.match(res.data.experienceDbYaml, /^scope: "on_demand"$/m);
});

test('renderClaudeRulesBundle keeps on-demand genes out of the always-on rules and indexes their reference file', () => {
  const bundle = renderClaudeRulesBundle([SHELL_GENE, EDITOR_GENE], {
    referenceDirLabel: '~/.claude/reference/evolver',
  });

  assert.match(bundle.rulesMd, /Split test -f and git push/);
  assert.doesNotMatch(bundle.rulesMd, /Focus the Lexical editor/);
  assert.match(
    bundle.rulesMd,
    /`webview-automation`.*Lexical 注入協定.*GEN_EDITOR_001.*`~\/\.claude\/reference\/evolver\/webview-automation\.md`/,
  );

  assert.strictEqual(bundle.domainFiles.length, 1);
  assert.strictEqual(bundle.domainFiles[0].fileName, 'webview-automation.md');
  assert.match(bundle.domainFiles[0].content, /Focus the Lexical editor before insertText\./);
  assert.match(bundle.domainFiles[0].content, /DO NOT EDIT MANUALLY/);
});

test('renderClaudeRulesBundle without on-demand genes writes no index section and no domain files', () => {
  const bundle = renderClaudeRulesBundle([SHELL_GENE]);
  assert.strictEqual(bundle.domainFiles.length, 0);
  assert.doesNotMatch(bundle.rulesMd, /按需讀取/);
});

test('resolveEvolverPaths derives Claude settings and reference dir from a custom claudeRulesFile', () => {
  const paths = resolveEvolverPaths({
    claudeRulesFile: path.join('/x', '.claude', 'rules', 'common', 'evolver-genes.md'),
  });
  assert.strictEqual(paths.claudeSettingsFile, path.join('/x', '.claude', 'settings.json'));
  assert.strictEqual(paths.claudeReferenceDir, path.join('/x', '.claude', 'reference', 'evolver'));
});

test('persisted sync writes on-demand reference files, removes them on revert, and keeps hand-written files', () => {
  withTmp((tmpRoot) => {
    const claudeDir = path.join(tmpRoot, '.claude');
    const targetPaths = {
      experienceDbGenesDir: path.join(tmpRoot, 'experience-db', 'genes', 'evolver'),
      claudeRulesFile: path.join(claudeDir, 'rules', 'common', 'evolver-genes.md'),
      claudeHooksFile: path.join(claudeDir, 'hooks', 'evolver-guard-rules.json'),
      claudeRepoDir: path.join(tmpRoot, 'claude-config-repo'),
      geminiDynamicRulesFile: path.join(tmpRoot, '.gemini', 'memory', 'coding', 'dynamic_rules.md'),
    };
    fs.mkdirSync(targetPaths.claudeRepoDir, { recursive: true });
    const referenceDir = path.join(claudeDir, 'reference', 'evolver');
    fs.mkdirSync(referenceDir, { recursive: true });
    const handWritten = path.join(referenceDir, 'notes.md');
    fs.writeFileSync(handWritten, '# my notes\n', 'utf8');

    const wb = new EvolverWorkbench({ persistToDisk: true, targetPaths });
    assert.strictEqual(wb.approveGene('GEN_DOM_LEXICAL_INSERT_005').success, true);

    const lexicalRef = path.join(referenceDir, 'webview-automation.md');
    assert.match(fs.readFileSync(lexicalRef, 'utf8'), /Lexical/);
    const mirrorRef = path.join(
      targetPaths.claudeRepoDir,
      'reference',
      'evolver',
      'webview-automation.md',
    );
    assert.strictEqual(fs.readFileSync(mirrorRef, 'utf8'), fs.readFileSync(lexicalRef, 'utf8'));

    const rulesMd = fs.readFileSync(targetPaths.claudeRulesFile, 'utf8');
    assert.doesNotMatch(rulesMd, /selectAll -> insertText/);
    assert.match(rulesMd, /GEN_GIT_GUARD_HOOK_SPLIT_003/);

    assert.strictEqual(wb.revertGene('GEN_DOM_LEXICAL_INSERT_005').success, true);
    assert.strictEqual(fs.existsSync(lexicalRef), false);
    assert.strictEqual(fs.existsSync(mirrorRef), false);
    assert.strictEqual(fs.existsSync(handWritten), true);
  });
});
