// 防的是：browser-testing 種子 gene 叫人用 el.checked = true 繞過 DOM 事件（框架狀態不更新），或反過來把正常的 page.check() 當成禁止寫法。
// 依據：2026-12-02 以 Playwright 1.60.0 + Chrome 158 實測，label 包住的 checkbox 用 check() 只點一次、事件 1/1/1；
// 直接設 el.checked = true 則 click/input/change 皆為 0，綁在 change 的應用狀態仍為 false。
const test = require('node:test');
const assert = require('node:assert');
const { createDefaultGenes } = require('../evolver/evolver-workbench.js');

function playwrightGene() {
  const gene = createDefaultGenes().find((g) => g.geneId === 'GEN_UI_PLAYWRIGHT_LABEL_001');
  assert.ok(gene, 'GEN_UI_PLAYWRIGHT_LABEL_001 should exist in default genes');
  return gene;
}

test('playwright label gene: directive recommends check() and forbids setting checked directly', () => {
  const { ruleDirective } = playwrightGene();
  assert.match(ruleDirective, /check\(\)/);
  assert.match(ruleDirective, /禁止/);
  assert.doesNotMatch(ruleDirective, /禁止呼叫 page\.check\(\)/);
  assert.doesNotMatch(ruleDirective, /一律改用 page\.evaluate/);
});

test('playwright label gene: hook warns on direct checked assignment, not on page.check()', () => {
  const re = new RegExp(playwrightGene().hookGuard.matchRegex);
  assert.ok(re.test("checkbox.evaluate('el => el.checked = true')"));
  assert.ok(re.test('el.checked=true'));
  assert.ok(!re.test("await page.check('#agree')"));
  assert.ok(!re.test("page.getByLabel('同意').check()"));
});
