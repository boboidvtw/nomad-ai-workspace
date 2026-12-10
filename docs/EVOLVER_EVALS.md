# Evolver 基因評測（Gene Evals）

## 評測是什麼

Evolver 的每個基因（gene）都有 `verification.evalScript`：一個 repo 內、相對於 repo 根目錄的 node:test 檔案（`*.test.js` / `.cjs` / `.mjs`），用來檢查這個基因的主張是否成立，例如規則文字、hook 的比對 regex，或它要保護的那段程式碼。評測就是用 `node --test` 實際執行這個檔案，讀 node 自己印出的 summary。評測不呼叫任何模型，所以不需要 LM Studio。

目前有 evalScript 的種子基因：

| 基因                          | evalScript                                                    |
| ----------------------------- | ------------------------------------------------------------- |
| `GEN_UI_PLAYWRIGHT_LABEL_001` | `packages/core/src/__tests__/evolver-playwright-gene.test.js` |
| `GEN_UI_WEBVIEW_THROTTLE_002` | `packages/desktop/src/__tests__/layout-engine.test.js`        |

其他基因（含合成出來的候選基因）沒有 evalScript，維持 `UNVERIFIED`。

## 狀態

| 狀態         | 什麼時候                                                                                                                          | 記錄的內容                                                                                                  |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `VERIFIED`   | node --test 印出 summary、至少執行 1 個測試、0 個失敗、結束碼 0                                                                   | `passRate`、`regressionPassed` / `regressionTotal`（通過數／實際執行數，不含 skipped、todo）、`evaluatedAt` |
| `FAILED`     | 有測試失敗，或結束碼不是 0                                                                                                        | 同上；shadow-sandbox 閘門會擋下 `FAILED` 基因的核准                                                         |
| `UNVERIFIED` | 沒有 evalScript、路徑不在 repo 內或不是 test 檔、檔案不存在（打包版 App 不含測試檔）、逾時（預設 120 秒）、沒有 summary、0 個測試 | 不寫任何數字；**原本的紀錄保持不變**，結果附上原因                                                          |

結果寫進 experience-db 的 `<geneId>.json` / `.yaml`（`verification.status`、`pass_rate`、`regression_passed`、`regression_total`、`evaluated_at`），重開 Studio 會讀回來。`~/.gemini/memory/coding/dynamic_rules.md` 與 `~/.claude/rules/common/evolver-genes.md` 的每條基因後面會標 `*(驗證: 未驗證)*`、`*(驗證: 已驗證 12/12，2026-12-10)*` 或 `*(驗證: 驗證失敗 10/12，…)*`。

## 怎麼執行

- **指令列**：`npm run evolver:eval` 跑所有有 evalScript 的基因，只顯示結果、不寫檔；指定基因 `npm run evolver:eval -- GEN_UI_PLAYWRIGHT_LABEL_001`；加 `--write` 才會記錄結果並同步三庫（等同 Studio 的行為）；`--json` 輸出完整結果。有基因 FAILED 時結束碼為 1。
- **Studio**：Evolver 工作台的基因卡片有「🧪 執行 Eval」按鈕（只在有 evalScript 時出現），輸出顯示在沙盒終端機。IPC：`nomad:evolver-run-gene-eval`（`{ geneId }`）、`nomad:evolver-run-gene-evals`。
- **程式**：`EvolverWorkbench#runGeneEval(geneId)`、`#runGeneEvals(geneIds?)`；底層是 `packages/core/src/evolver/gene-eval-runner.js` 的 `runGeneEvalScript`。

## 還沒做的

- 合成候選基因時不會自動產生 evalScript；要讓新基因變成 VERIFIED，得先替它寫一個 test 檔並填進 `verification.evalScript`。
- 沒有「重播 Error → Fix 軌跡」或用模型跑回歸提示詞的評測；目前只支援確定性的 node:test 檔案。
- 打包版 App 不含測試檔，所以在打包版裡按 Eval 一律得到 UNVERIFIED；要在 repo 的開發環境（`npm run desktop`）或用指令列跑。
- 是否改成「沒有 VERIFIED 就不能核准」仍維持 `docs/out-of-scope/evolver-block-unverified-approval.md` 的決定：目前只擋 FAILED 與量到低於 1.0 的通過率。
- `GEN_UI_WEBVIEW_THROTTLE_002` 的 evalScript 是整個 layout-engine 測試檔，涵蓋的不只這個基因。
