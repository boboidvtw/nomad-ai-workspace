# 📝 版本變更日誌 (Changelog)

本專案遵循 [Semantic Versioning 2.0.0](https://semver.org/) 規範，並以 [Keep a Changelog](https://keepachangelog.com/) 格式維護版本變更。

---

## [Unreleased]

### 🐛 修正 (Fixed)

- **同一個設定檔可以同時開兩個 Studio**：Studio 沒有單一執行個體鎖，第二次啟動會再開一個 Electron，跟第一個搶同一份使用者資料（Chromium 會重設打不開的 quota／service worker 資料庫），兩邊也都會跑排程和 Bot 派送，同一個提示可能送出兩次；橋接埠 8765 被占用時又會自動改用 8766，看起來一切正常。2026-12-10 從 repo 重複啟動時實際發生。現在第二次啟動只會把已開的視窗叫到前面然後結束；需要在另一份設定檔上同時跑時，可設 `NOMAD_ALLOW_MULTIPLE_INSTANCES=1`。
- **擷取檢查一不小心就對真實帳號送出幾十則訊息**：`scripts/bots-capture-check.mjs` 沒有參數時會對所有網頁版 Bot 各送 10 次，某個 Bot 壞掉（登出、限流、擷取失敗）也會把 10 次全部送完。2026-12-10 實機驗證時因此送出了約 95 則探測訊息。現在一定要用 `--bots` 指定 Bot（或明確加 `--all`）；總數超過 10 則要加 `--yes`；同一個 Bot 連續 2 次失敗就停止對它送出（加 `--keep-going` 才會繼續）；開始前先印出會送出幾則、送給誰。
- **Copilot 送出成功卻回報「Copilot did not send the prompt」**：注入腳本只用「問題泡泡數量增加」或「開始串流」判斷送出成功。Bot 的永久對話很長，Copilot 只掛載最近幾個回合，數量不會增加；回覆又短又快時也可能錯過串流，結果明明送出了卻被當成失敗（2026-12-10 實機 10 次有 2 次）。現在最後一個問題換成新的、或編輯器在點擊後自己清空，也算送出成功；真的沒送出時仍會回報失敗。補上三個 jsdom 測試。
- **Grok、登出頁面與長對話的 Bot 擷取問題（#104、#105、#106）**：grok.com 改版後回覆選擇器只命中空的 footer，擷取到空字串；grok.com 的對話列表是虛擬化的，長對話裡回覆數量不再增加，等不到新回覆；登出或被限流的頁面沒有輸入框，送出先失敗，Bot 變成 unknown 而不是「需要你」。三個都已修正，並在 SPEC-AGENT-BOTS §11.4 記錄實機驗證結果。
- **Copilot 與 Perplexity 沒有 blocked 偵測規則**：這兩個平台在 `state-manifests.js` 裡完全沒有規則，Copilot 登出時頁面會跳到 `login.microsoftonline.com`（2026-12-10 實機看到），Bot 卻不會變成「需要你」。現在 Copilot 有登出（Microsoft 登入頁網址）、用量上限、限流三條規則，Perplexity 有用量上限、限流兩條。文字規則一樣只看 alert／dialog／banner／status 區塊，回覆內容提到「rate limit」不會誤判。另外新增頁面 fixture 測試：用 jsdom 跑真正的頁面快照腳本，涵蓋六個平台的用量上限與限流通知，以及回覆內文不誤判。
- **排程的 `cronExpr` 存了卻從來不會執行**：`RecurringScheduler` 只看 `intervalMs`，用 cron 表達式建立的排程只會每 5 分鐘（預設間隔）跑一次，行事曆的「預計」也完全忽略它。現在有 `cronExpr` 就依它的時間執行（5 欄位 cron 與 `@daily` 等縮寫；`timeZone` 填 IANA 時區，不填用這台電腦的時區，跨夏令時間也正確），每次執行後算出下一次並先寫入磁碟，重開 Studio 不會重複觸發；關機期間錯過的只補跑一次再等下個時間點，不會一次補好幾輪。表達式寫錯、時區不存在或像 `0 0 31 2 *` 這種永遠不會發生的日期，建立時直接回 400 並說明原因；已存檔但解析失敗的排程會被停用並記下 `lastError`。排程行事曆的預計時間改用同一套 cron 解析，預測和實際執行一致。
- **Evolver 沙盒閘門在 Studio 裡讀不到測試結果**：「執行沙盒測試」只認 `node --test` spec 格式的 `ℹ tests` 摘要，但 Electron 45 內建的 Node 22 在沒有終端機時預設輸出 TAP 格式（`# tests`），結果總是顯示「no test summary found」並判定失敗。現在兩種格式都能讀。

### ✨ 新增 (Added)

- **Dashboard 可以直接建立 cron 排程**：之前 `cronExpr` 只能用 API 建立，介面上沒有欄位。「新增定時巡檢排程」的執行週期多了「自訂時間（cron 表達式）」，選了就能填 5 欄位 cron（或 `@daily` 等縮寫）和時區（留空用這台電腦的時區）。表達式寫錯時直接顯示伺服器回的原因；排程卡片和 Bots 分頁裡 Bot 的排程清單都會顯示 `cron 0 9 * * *（Asia/Taipei）`，不再一律寫「每 5 分鐘」。
- **Evolver 基因評測真的會執行了**：基因的 `verification.evalScript`（repo 內的 node:test 檔）現在可以用 `node --test` 實際執行並記錄結果。全部測試通過才是 `VERIFIED`，有失敗或結束碼不是 0 就是 `FAILED`，並寫下真實的通過數／執行數與 `evaluated_at`；沒有 evalScript、檔案不存在（打包版 App 不含測試檔）、逾時或沒有 summary 時維持 `UNVERIFIED`、不寫任何數字，也不會蓋掉之前量到的結果。shadow-sandbox 閘門會擋下 `FAILED` 基因的核准；`dynamic_rules.md` 與 Claude 規則檔的每條基因後面會標明「未驗證／已驗證 12/12／驗證失敗」。執行方式：`npm run evolver:eval`（預設只顯示，加 `--write` 才記錄並同步三庫）、Evolver 工作台基因卡片的「🧪 執行 Eval」按鈕。`GEN_UI_PLAYWRIGHT_LABEL_001` 補上 evalScript（`evolver-playwright-gene.test.js`）。評測不呼叫模型。說明見 `docs/EVOLVER_EVALS.md`。

### 🔒 安全性 (Security)

- **清掉 Dependabot 的 30 個安全警示（1 critical、20 high、6 moderate、3 low）**：全部在根目錄 `package-lock.json`，其中只有 katex 是正式相依（low），其餘都是開發／打包工具鏈，不會進到擴充功能或 Studio 的執行環境。
  - `cross-spawn` 7.0.6 → 7.1.2（GHSA-ghv9-86vm-4v8m critical、GHSA-m6qr-m48x-3xhh、GHSA-w3gc-668g-rf8f）；`node-forge` 1.4.3 → 1.4.4（GHSA-w73w-hhm4-q25p）；另外 `npm audit` 回報但 Dependabot 沒列出的 `ws` 8.22.0 → 8.23.2（high）。
  - `tar` 7.5.22 → 8.1.6，一次修掉 18 個 high／moderate 警示。electron-builder 與 node-gyp 都還鎖在 tar 7，所以用 `overrides` 強制升級；`@electron/asar` 同步升到 4.3.4（跟著用 glob 14，修掉 GHSA-c6wh-w8c3-cv3g），`minimatch` 統一為 11.0.12（GHSA-c859-jr93-m5j4、GHSA-g3hv-75wg-m249），`css-what` 升到 8.1.0（GHSA-4x64-245j-54h4），`node-notifier` 底下的 `uuid` 8.3.2 改用 11.1.1（GHSA-w5hq-g745-h8pq）。
  - `katex` `^0.16` → `^0.18.2`（GHSA-238p-pmpm-9mq7，根目錄與 `packages/gemini-nexus` 都改）。
  - 驗證：`npm audit` 0 個漏洞；Studio 打包（`electron-builder --dir`，macOS 與 Linux）、三個瀏覽器版本、docs 建置和所有 CI 檢查都通過。

---

## [1.4.0] - 2026-12-10

### 🗑️ 移除 (Removed)

- **ComfyUI**：本機已解除安裝，移除 Dashboard 卡片、一鍵啟停、搜尋項目、Laya 分流選項與使用手冊中的說明。

### 🐛 修正 (Fixed)

- **桌面版 release workflow 從來沒有成功過**：electron-builder 在 CI 偵測到 `GITHUB_TOKEN` 會自動嘗試發佈，又因 `packages/desktop/package.json` 沒有 `repository` 而在三個平台都失敗。現在建置一律 `--publish never`，發佈交給 release job；desktop 套件補上 `repository`、`homepage`；macOS 在沒有 Apple Developer ID / 公證憑證時產出未簽章（ad-hoc）的 dmg / zip；沒有產出檔案時直接失敗，不會發出空的 release。
- **Desktop Agent 用視窗標題找不到視窗**：macOS 不給沒有「螢幕錄製」權限的 App 讀 CoreGraphics 的視窗標題（會變成空白或 App 名稱），打包版因此每次都誤報 `WINDOW_NOT_FOUND`。現在比對不到時，會對標題被隱藏的視窗（最多 5 個）各取一次快照，改用輔助使用 API 讀到的真實標題比對，選中的快照直接沿用，不必再授權螢幕錄製；`list-windows` 本身失敗（例如 `PERM_DENIED`）時，也會回報原本的錯誤，不再一律說找不到視窗。實測打包版（只有輔助使用授權）依「下載」選中 Finder「下載項目」視窗。
- **刪除會議室後看不到「已刪除會議室」**：重新載入會議室清單（包括伺服器送來的 `room:removed` 事件）會清空狀態列。現在它只清掉自己寫的「會議室需要在 Nomad Studio 內使用」。
- **Evolver 重開 Studio 會刪掉 `dynamic_rules.md` 裡其他工具寫的內容**：Studio 每次啟動都會建立 `EvolverWorkbench({ persistToDisk: true })` 並同步三個輸出，原本會把 Evolver 區塊整段重寫，連 `knowledge_injection.py` 寫在區塊裡的「Harness² 元件成本階層」段落和各基因後面的 `Auto-Trigger Route` 註記一起刪掉。現在只重建區塊裡的基因條目，前言和其他工具寫的註記都會保留，基因也改成依 gene ID 排序，兩個寫入者不再互相調換順序。
- **Evolver 把沒跑過的評測寫成 100% 通過**：種子基因和合成的候選基因原本預設 `pass_rate: 1.0`、`74/74`，還指向 repo 裡不存在的 eval 腳本。現在沒有實際跑過的評測一律標為 `UNVERIFIED`，通過率與回歸數字為 `null`，不存在的 eval 路徑也移除；shadow-sandbox 閘門把缺少的通過率當成「未量測」，有回報且低於 1.0 的仍然擋下。決定維持允許核准 `UNVERIFIED` 基因，理由記在 `docs/out-of-scope/evolver-block-unverified-approval.md`。
- **Playwright 勾選框基因教 AI 繞過 DOM 事件**：`GEN_UI_PLAYWRIGHT_LABEL_001` 原本叫 AI 不要對被 `<label>` 包住的勾選框用 `page.check()`，改用 `evaluate` 直接設 `el.checked = true`。實測 Playwright 1.60.0 + Chrome 158，各種被 label 包住的勾選框用 `check()` 都只點一次並觸發 click/input/change；直接設 `el.checked = true` 不會觸發任何事件，靠 change 更新的畫面狀態仍是 false。基因改為建議 `locator.check()` 或 `getByLabel(...).check()`，再用 `toBeChecked()` 斷言，並禁止直接指定 `checked`；hook guard 改為對 `.checked = true` 發出警告。
- **Claude 規則檔宣稱有不存在的 guard hook**：`~/.claude/rules/common/evolver-genes.md` 每條基因都列一行 `PreToolUse Guard`，但 Claude 端沒有任何 hook 會讀 `evolver-guard-rules.json`。現在只有 `~/.claude/settings.json` 裡有 hook 指令引用 `evolver-guard` 時才輸出這一行。

### ✨ 新增 (Added)

- **Dashboard「🐙 GitHub 盤點」分頁**：顯示 boboidvtw 帳號 2026-11-07 的快照，分成三個分頁。「Fork」把 24 個 fork 分成「有在開發」「只做繁中化」「雜訊／過時」，每個都附上領先／落後的 commit 數、上游是否封存，以及建議怎麼處理。「星標」列出 367 個星標 repo，可以依分類（關鍵字自動判斷，有誤差）、風險、上游已封存、超過一年沒更新來篩選或搜尋，有風險的排在最前面。「已刪除」列出這次刪除的 5 個空 fork，附上重新 fork 的指令。資料在 `packages/dashboard/github-inventory.json`，由 `composeDashboard()` 內嵌進頁面；這是快照，不會自動更新。
- **Desktop Agent：指定視窗、網頁輸入框備援**：App 有多個視窗時，可在新的「視窗標題」欄填一段標題，只操作標題含這段文字的視窗，整個任務固定在同一個視窗（找不到就立即結束，不會改操作別的視窗；視窗被關掉會依標題重選）。`type` 在 Safari／Chromium 網頁欄位被回報「結果不符」時，會先確認文字是否其實已寫入（避免重複輸入），再改用 `set-value`（不搶焦點，單行欄位可用）；Safari 多行文字框只能實體輸入，需勾選新的「允許實體輸入」（會搶焦點與游標）。實測 Finder 三個視窗依標題選中、系統設定唯讀讀取側邊欄成功；Safari 表單的工具層正常，但 27B 本機模型端到端仍會在送出後重複輸入而未收尾。評估過 `agent-desktop mcp`，維持現行 CLI 迴圈，原因見 `docs/out-of-scope/desktop-agent-mcp.md`。
- **刪除會議室**：Bots 分頁的會議室多了「🗑 刪除會議室」（會先確認，逐字稿與決議一併刪除，無法復原）。API：`DELETE /api/bots/rooms/:id`；成員還在回覆時回 409，先按 Stop 等它結束。
- **ComfyUI、Adminer 比照 Hermes 開啟介面**：兩張卡的固定連結（服務沒開也能點、會開到打不開的頁面）改成服務清單的 `ui`：按「▶ 啟動」完成後自動開啟，執行中才顯示「🌐 開啟介面」。LM Studio 的 1234 是純 API 沒有網頁，所以移除原本的連結。
- **Dashboard 一鍵開啟 Hermes Agent**：Hermes 卡片新增「Hermes Agent（終端機）」，按「▶ 開啟」會開一個終端機視窗執行 `hermes`，不必再自己開終端機。有網頁介面的服務（目前是 Hermes Web 的 http://127.0.0.1:9119）按「▶ 啟動」完成後會自動用系統瀏覽器開啟介面；已在執行時可按新的「🌐 開啟介面」，取代原本服務沒開也能點的固定連結。介面網址寫死在服務清單，只允許本機位址。見使用手冊 7.12。
- **本機模型操作桌面 App（Desktop Agent）**：Studio 側邊欄「⚙️ 設定」新增「🖥️ 本機模型操作桌面 App」，由 LM Studio 的本機模型透過 [agent-desktop](https://github.com/vercel-labs/agent-desktop)（Apache-2.0）操作 macOS App，畫面逐步顯示每次工具呼叫與結果。只開放讀畫面、點擊、輸入文字與完成四個工具，預設 8 步上限、可中止；App 沒開或沒權限時立即停止並說明原因。實測 Finder 與 TextEdit 任務皆完成。見使用手冊 7.15。
- **排程行事曆**：Dashboard 新增「📅 排程行事曆」分頁，用月曆顯示每個排程預計何時執行、已經跑過幾次（失敗標紅），以及交付功能的回讀到期日與目標日，依你的時區切日。API：`GET /api/calendar`。
- **交付生命週期（借鏡 [Cumora](https://github.com/yetone/cumora) SHIPPING.md，MIT）**：Dashboard 新增「🚢 交付」分頁，功能從草稿走到上線後回讀，每一關都要證據。建造者不能讓自己的方格通過；方格失敗會自動建立摩擦與回歸項目；回讀逾期會自動標記。證據方格可連結任務，任務在 review gate 核准就通過。API：`/api/shipping/*`，資料存在 `~/.nomad/shipping.json`。
- **Bots 從會議室推進交付方格（借鏡 Cumora 的 `cumora ship` 指令）**：會議室成員可以在回覆裡寫 `SHIP:` 開頭的行回報交付工作，支援 `square`（running / passed / failed，附 `--evidence`）、`friction`、`regression`、`create`。身分由會議室認定為回覆的 `@handle`，不採自稱；Bot 只能回報指派給它（方格負責人）的方格、不能改已通過的方格，建造者不能讓自己的方格通過，摩擦與回歸只能寫在它參與的功能上，推進狀態、發布、核准、冒煙測試與回讀仍只限人在「🚢 交付」分頁操作。執行結果寫回逐字稿（標示「🚢 交付」），被拒絕時 Bot 下一輪看得到原因；每位成員的提示詞會列出指派給它的方格。
- **交付分權比對更嚴格**：建造者、核准者比對忽略大小寫與開頭的 `@`，`@Claude` 不再能繞過列為 `claude` 的建造者。
- **會議室協作規則（借鏡 [Cumora](https://github.com/yetone/cumora)，MIT）**：
  - 成員沒有新內容時可回 `[PASS]` 讓位，逐字稿顯示為「讓位」，不放進下一位的上下文。
  - 與最近 12 則逐字相同的發言（忽略大小寫、空白與句尾標點）會被攔截，顯示為刪除線，不進上下文。
  - 成員回覆中以 `DECISION:` 或 `決議：` 開頭的行會收進會議室的「📌 決議」清單（最多 50 條）。舊的 `rooms.json` 照常載入。
  - 重複的決議只記一次；最近 20 條決議會附在每位成員的提示詞裡，討論拉長後也不會忘記已定案的事。
- **Dashboard 一鍵啟動與關閉**：每張卡片都能直接啟動或關閉該項目，並附操作說明。動作由本機白名單執行，按鈕只送服務 ID。
- **Evolver 的 Claude 領域基因改為按需載入**：基因新增 `scope`。`general` 與 `shell-governance` 留在常駐的 `~/.claude/rules/common/evolver-genes.md`；其他領域寫到 `~/.claude/reference/evolver/<domain>.md`，常駐檔每個領域留一行索引，說明什麼時候去讀。放在子目錄是因為 agent-prompts 的 `install-claude.sh` 會刪掉 `reference/*.md`。基因撤銷時，它對應的產生檔會被清掉；沒有產生標頭的手寫檔保留。

### 🔒 安全性 (Security)

- **DOMPurify 3.4.17 升到 3.5.1**：修正正式相依的 high 等級漏洞 GHSA-hrxw-jjj6-2g2j（`SAFE_FOR_TEMPLATES` 繞過：巢狀 `<form>` 讓樣板運算式在消毒後的輸出重新解析時重新組合），以及 3.4.18 修正的 GHSA-qm7q-q8h9-jg8q。專案沒有使用 `SAFE_FOR_TEMPLATES`，3.5.x 的行為變更（`IN_PLACE`、`WHOLE_DOCUMENT`、DOM 節點輸入、`RETURN_DOM` 型別）都不影響目前的用法，所有呼叫都是傳入字串。
- **桌面版 Electron 40 升到 45.2.1**：40 已不在官方支援範圍（只維護最新 3 個大版本），Chromium 漏洞不再修補。版本改為固定值，因為 electron-builder 找不到被提升到根目錄的 Electron。
  - macOS 上未簽章的版本從 Electron 42 起發不出系統通知；Bot 需要處理時改為 Dock 圖示跳動，App 內的 HUD 標記不變。
  - 根目錄的 `npm run desktop`、`desktop:dev` 改呼叫桌面套件自己的指令。
- **mermaid 11.12.2 升到 12.2.0、DOMPurify 升到 3.4.17**：移除 Chrome、Edge、Safari 擴充套件與 Studio 裡 critical 等級的 DOMPurify XSS 漏洞，以及 mermaid 的 CSS 注入、prototype pollution 與 DoS 漏洞。
  - 明確設定 `look: 'classic'`、`layout: 'dagre'`，圖表外觀與排版和升級前相同（mermaid 12 預設改為 `neo` 與 ELK）。
- **Firefox 版與 gemini-nexus 也改用 mermaid 12.2.0**：移除 `mermaid-legacy`（9.2.2）與 gemini-nexus 的 10.9.8，正式相依的 audit 從 6 項降到 2 項（剩 katex 的 low 等級）。
  - Firefox 先前不能升級的原因：mermaid 內含的 lodash 用 `Function("return this")()` 找全域物件，在 Firefox content script 會被 CSP 擋下，flowchart、class、state、mindmap、pie 因此全部畫不出來。Firefox 建置現在把它換成 `globalThis`（`scripts/firefox-global-this.ts`），實機 Firefox 159 八種圖表全數正常，AMO lint 的 `DANGEROUS_EVAL` 警告也一併消失。
  - Firefox 從此支援 mindmap、xychart 等 9.2.2 沒有的圖表類型。
  - gemini-nexus 同樣設定 `look: 'classic'`、`layout: 'dagre'`，外觀不變。

### 🔧 修正 (Fixed)

- **Studio 側邊欄無障礙與打包瘦身**：側邊欄分頁按鈕加上 `role="tab"`、不含 emoji 的 `aria-label` 與隨切換更新的 `aria-selected`，關閉「✕」改成有標籤的按鈕；打包時排除 `src/**/__tests__` 與 `@nomad/*` 套件內的測試檔。使用手冊 7.15 補上「打包版需要另外授權輔助使用」，英文版補齊 7.15。
- **接力標題不再把簡單問題標成「設計」**：「6 加 2 是多少？」原本得到「1103 \| 設計 \| 6加架構設計」，現在是「1103 \| 研究 \| 6加2是多少」。沒有關鍵字的問句歸為「研究」；太短的主題改為接上後面的字，不再硬補「架構設計」。
- **Claude、ChatGPT、Grok、Perplexity、Copilot 也能偵測被吞掉的提問**：原本只有 Gemini 會在 20 秒內沒看到送出的提問時自動重送一次、再失敗就立刻報錯；其他平台要等到逾時。四個平台的提問元素已在實際頁面確認。Copilot 登入後也確認並啟用（`[data-testid="chatQuestion"]`）。
- **圓桌、Bot 與任務的實機問題**：
  - 工作區存檔的最後一棒不再重複一筆，回合數也與紀錄一致。
  - 輸入框留有上次沒送出的文字時，新提示會取代它，不再兩段一起送出（Gemini 曾收到重複兩次的提示）；平台還在回答上一則時，不再誤報「已送出」。
  - 從未顯示過的 Gemini 面板會完成回覆卻不畫出內容，Bot 與任務因此逾時；現在等待回覆期間，該平台會在使用者畫面後方保持渲染，和圓桌發言者一樣。視窗縮放時也不再重排面板。
  - Perplexity 任務不再把追問框裡的 Pro 升級提示當成回覆。
  - Grok Bot 綁定的對話已無法開啟時，不再把提示打進擴充功能的輸入框；會自動改開新對話並重試一次。
  - Dashboard 的 Nomad AI Studio 卡片在 Studio 執行中也顯示「未啟動」、無法按關閉；現在狀態正確，關閉可用。
  - Hermes Telegram 閘道新版改由 python 啟動，卡片原本判為逾時、也關不掉；現在兩種啟動方式都認得。
  - 經由 `/api/prompt` 送到剛載入的平台時，輸入框還沒出現就直接失敗；現在最多等 20 秒再送。
  - 回覆裡的數學公式原本會被讀成兩份亂碼，交給 Perplexity 時被判定輸入失敗；現在各平台都把公式讀成 TeX（`$…$`），接力可以完整傳遞。

- **Dashboard 服務控制收尾**：
  - 關閉時忽略 SIGTERM 的程式，10 秒後再核對一次指令列，相符才 SIGKILL；連接埠已換成別的程式時不會強制結束。
  - Docker 類服務啟動失敗時（例如 OrbStack 自動更新途中重啟 VM），重新開啟引擎後自動再試一次。
  - Laya 改經由 Nomad 的 `/api/laya/systemone`、`/api/laya/health` 呼叫，不再需要在 Laya 的 `serve.py` 加 CORS，更新 Laya 也不會失效。
  - 移除「Nomad 專案協調器」卡片與相關指令：協調器程式已不在本機，也沒有遠端 repo。

- **Dashboard 狀態改為實測**：狀態列原本固定多算 4 個服務，部分卡片顯示寫死的文字（例如協調器已不存在卻顯示 Stack Ready）。現在都由本機實際檢查。
- **修正卡片上失效的指令**：ComfyUI、Hermes、PostgreSQL、Redis 的指令指向不存在的環境、路徑或未安裝的工具；移除已不存在的 Telegram 審批橋接。

- **Laya 卡片指令與操作說明**：Dashboard 的啟動指令原本指向不存在的 `app.main:app`，現在改用 `start_service.sh`，並補上停止與驗證指令。Laya 實驗室新增操作說明，使用手冊新增 7.11 章。
- **IDE 頁面標示範例內容**：Diff、中間回覆、沙盒與預算數字都還是範例，現在畫面會直接標示，不再顯示「合併至主幹」「74/74 PASS」這類沒有實際發生的說法，並新增可展開的操作說明。
- **圓桌實測找到的接力問題**：
  - ChatGPT 首頁有隱藏的輸入框與回覆副本，原本會把文字打進隱藏輸入框、讀到隱藏內容；現在只用看得見的那一個。
  - Gemini 新回覆還沒出現時，舊回覆不再被當成這一棒的答案。
  - Grok 不再把「Grok 運作了 6s」標頭當成回覆；本文是空的就略過這一棒。
  - 平台剛載入、輸入框還沒出現時，最多再等 20 秒，不會直接略過。
  - Grok、Gemini 在隱藏面板不會畫出回覆，導致抓到空白；輪到它們時，面板會留在目前畫面後方保持渲染，畫面不變。
  - Claude 思考或執行工具時不再被提早結束；其他平台的串流卡住判定由 60 秒放寬為 3 分鐘。
  - Perplexity、Copilot 的編輯器改動少量字元時不再拒絕送出；內容被截短超過 1% 仍會拒絕。

- **圓桌接力不再截斷回覆、不再遺失原始問題**：
  - 每一棒的等待上限從 45 秒改為 10 分鐘，長回覆不會只傳出前四分之一；頁面完全沒動靜時 2 分鐘後略過。
  - 模型暫停思考不再被判定為回覆完成。Claude 思考中只抓到狀態列的問題也已修正。
  - 每一棒都會帶上使用者原始問題；「新協作對話」這類占位名稱不再當成專案主題。
  - 某一棒失敗時顯示「已略過」，下一棒沿用上一份有效回覆，不再收到錯誤字串。
  - 頁面呼叫限時 60 秒，注入卡住不會讓整輪停住；尚未開啟的平台會自動載入，不必手動切換。
  - 圓桌紀錄卡顯示完整回覆，不再只有前 60 字。

- **Perplexity Bot 回覆不再夾雜引用來源標籤**：perplexity.ai 會在句尾放「databricks +1」這類來源標籤，原本會被一起擷取進 Bot 回覆。現在讀取前會在副本中移除 `[data-pplx-citation]`，段落換行保留，頁面本身不受影響。

- **頂部列按鈕文字不再被擠成直排、工作區按鈕不再像功能按鈕**：
  - 工作區按鈕顯示的是目前工作區名稱；未命名時原本顯示「新協作對話」，容易誤認為和「AI 圓桌協作」是同一個功能。現在改成「未命名工作區」，舊資料中的「新協作對話」、「協作會話」也一樣顯示為未命名，滑鼠提示改為「目前工作區：點擊切換、重新命名或開新工作區」。
  - 「🤝 AI 圓桌協作」改名為「🤝 圓桌」，與側欄分頁名稱一致；完整說明移到滑鼠提示。
  - 頂部列按鈕改為不換行。視窗窄於 1760px 時，「設定 / HUD / 縮放」只顯示圖示，並隱藏快捷鍵提示；窄於 1420px 時，Dashboard 與 Bridge 也只顯示圖示（Bridge 改顯示 🔌）。1280–1800px 實測都放得下。

### ✨ 新增 (Added)

- **雲端同步新增 GitHub 私人 repo**：「同步方式」多了 GitHub，與 Google Drive、iCloud 並存。檔案結構和 Drive 相同（根目錄放 `gemini-voyager-*.json`，`Claude/`、`ChatGPT/`、`Gemini/`、`Grok/`、`Shared/` 子資料夾），內容有變才 commit，git 歷史就是版本紀錄。
  - 用只授權單一 repo 的 fine-grained token（Contents 讀寫）連線；公開 repo 或沒有寫入權限的 token 一律拒絕。Token 只存在本機，設定畫面不回顯。
  - `api.github.com` 是選用權限，按「儲存並測試」時才請求，既有安裝不會因為新權限被停用。
  - 寫入依序執行，遇到別台裝置先 commit（409/422）會重讀 sha 再試；超過 1 MB 的檔案改用 raw 讀取。
  - 第一次連線會在 repo 寫入說明檔案結構的 `README.md`，讓 Claude Code、Codex、ChatGPT 等工具讀得懂。設定步驟見 [docs/GITHUB_SYNC_SETUP.md](docs/GITHUB_SYNC_SETUP.md)。

- **同步刪除標記**：合併還原原本是取聯集，在一台裝置刪掉的資料夾、對話歸屬、提示詞與星標，下次合併會被補回來。現在背景會從 `storage.local` 的變更記錄刪除，同步時合併並上傳到 `Shared/sync-tombstones.json`，「全部同步」和 Popup 的「合併還原」都會先套用標記再合併。刪除後又編輯或重新加入的項目會保留；標記 180 天後清除；同步自身的寫入、「覆蓋還原」，以及一次清空 10 筆以上的重置都不會產生標記。Google Drive、iCloud、GitHub 都適用。

- **主程序執行紀錄檔**：打包版 app 沒有終端機，main process 的輸出原本會直接消失。現在 `console.log/info/warn/error` 會同步寫入 `main.log`（macOS 為 `~/Library/Logs/Nomad AI Studio/main.log`，權限 600），超過 1 MB 輪替成 `main.log.1`。
  - 另外記錄未捕捉例外（`fatal`）、未處理的 Promise rejection、renderer 與 child process 異常結束。
  - 托盤選單新增「顯示執行紀錄 (Log)」，在 Finder 中顯示該檔案。

- **Dashboard 直接在 Studio 內開啟**：頂部新增「📊 Dashboard」按鈕，Dashboard 以全畫面頁面顯示在 AI 分頁的位置，再按一次、點已顯示的平台標籤或切換版面就回到 AI 分頁。Bot 被擋下的提示也改成在 Studio 內開啟 `#bots`。
  - Dashboard 使用獨立的 `WebContentsView`（`persist:nomad-dashboard` session、sandbox），不載入 Nomad 擴充功能，也拿不到 AI 網站的 cookie；只能停留在 Bridge 的 `/dashboard`，其他連結交給系統瀏覽器。
  - 網址使用 Bridge 實際的 port（8765 被占用時會是 8766），不再寫死 8765。
  - 換主題時會重新載入已開啟的 Dashboard，馬上套用新主題。
  - 網址的 `#<分類>`（`#bots`、`#tasks`…）在頁面開著時改變也會切換分類。
  - HUD 保留「🌐 在瀏覽器開啟」按鈕。

- **外觀主題擴充為 12 款，新增明亮與繽紛系列**：原本 5 款都是深色，現在分成三組：深色（深夜深灰、太空純黑、賽博藍紫、極光翡翠、極簡冷銀）、明亮（晨光白、蜜桃晨曦、薄荷蘇打、薰衣草田）、繽紛（霓虹夜城、熱帶夕陽、海洋湛藍，以漸層為背景）。選主題時會一併套用它的建議強調色，之後仍可用色票覆蓋。
  - Studio 外框的顏色全部改為 CSS token（`--text-*`、`--fg-rgb`、`--panel-rgb`、`--well-rgb`、`--accent-rgb`、`--accent-2`、`--on-accent` 等）。強調色現在會套用到整個介面，不再只影響少數元素。
  - 每組主題的文字與強調色都經過 WCAG AA 對比計算（≥ 4.5:1，以半透明面板疊在背景上的實際顏色計算）。
  - 測試 `appearance-themes.test.js` 會在 jsdom 載入真正的 `index.html`，並阻擋再寫死深色主題的顏色。
- **Dashboard 跟隨 Studio 主題**：Studio bridge 提供 `/dashboard` 時，會把已存的主題與強調色注入成 `<style id="nomad-theme">`，明亮主題下也能閱讀。
  - 12 款主題資料移到 `@nomad/core` 的 `THEME_PRESETS`，成為唯一來源；Studio `index.html` 保留一份內嵌副本，由測試確保兩者一致。
  - `index.html` 與 `bots-panel.html` 約 200 處寫死的顏色改為 token（`--fg-rgb`、`--panel-rgb`、`--well-rgb`、`--primary-rgb`、`--bg-solid`、`--on-primary`、`--tint-*`）；回歸測試會阻擋舊的寫死顏色。
  - Daemon 沒有已存的外觀設定，提供預設深色樣式。換主題後需重新整理 Dashboard。
- **Bots（[SPEC-AGENT-BOTS](SPEC-AGENT-BOTS.md)，借鏡 Hermes Bot Mode 與 herdr）**：Agent Roster 升級為有身分的 Bot，不另建新的資料單位。
  - **持久化身分**：`~/.nomad/roster.json` 儲存 `@handle`、顯示名稱、persona、頭像、分組與隱藏狀態；Studio 是唯一寫入者，daemon 只讀。新增 `GET/POST /api/bots`、`GET/PATCH/DELETE /api/bots/:id`、`POST /api/bots/:id/seen`、`GET /api/bots/resolve?mention=`。
  - **永久對話（Canonical Bot Chat）**：第一次派工時開新對話、送出 persona，並綁定對話 URL；之後都在同一個對話裡執行。對話被刪除時自動改綁新對話並寫入 timeline。只接受各平台真正的對話 URL（`claude.ai/chat/…`、`chatgpt.com/c/…` 等）。
  - **五態狀態**：`idle / working / blocked / done / unknown`。`blocked` 依 `state-manifests.js` 的規則偵測（用量上限、被登出、rate limit），只看 alert / dialog 區塊，不看 AI 回覆內文。偵測到時發系統通知與 Studio 提示，並持續等待最多 15 分鐘，lease 不會過期。
  - **Routines 綁定 Bot**：排程指派對象必須存在於 roster；指派給網頁版 AI 的排程預設關閉，需手動開啟；每次執行都寫入該 Bot 的 timeline，標籤格式為 `[bot:<handle>] <名稱>`；新增 `GET /api/bots/:id/routines`。
  - **@mention 與 Bot 互傳訊息**：`POST /api/bots/mentions` 會把提問平行派給每個被 @ 的 Bot；`POST /api/bots/messages` 與 MCP tool `message_agent` 讓 Bot 互相傳訊，訊息會附上發送方署名。以 hop 上限（4）加滑動視窗 loop guard（5 分鐘 20 則）防止無限互傳。
  - **Group Rooms**：多個 Bot 共用一份逐字稿，依序或以 debate 方式發言；發言進行中送出的訊息會排隊；Stop 暫停全部成員，`@member` 恢復單一成員、`@all` 全部恢復；儲存於 `~/.nomad/rooms.json`；API 為 `/api/bots/rooms/*`。
  - **herdr runner**：`platform: 'herdr'` 的 Bot 透過 `herdr agent prompt --wait` 與 `herdr agent read` 驅動終端機裡的 CLI agent（Claude Code、Codex…），一律以 `execFile` 執行，不經 shell。
  - **Dashboard Bots 分頁**：名單、狀態燈、persona 編輯、routines、timeline、@mention 指派與會議室，經 SSE（`bot:updated`、`room:*`）即時更新；所有 API 文字都以 `textContent` 呈現。Studio 收到 `nomad:bot-blocked` 時顯示提示，點擊開啟 `/dashboard#bots`。
  - **Drive 同步**：推送時多寫一個 `nomad-bots.json`，只含 persona 與設定，不含對話 URL 與執行狀態；拉取時合併回來。
  - **回滾開關**：Studio 設定 `bots.enabled: false` 即回到 bots 之前的行為。

### 🔒 安全性 (Security)

- **Daemon (:8765) 與 Studio Bridge 本地閘道驗證**：所有 `/api/*` 端點改為需要 Bearer Token（`Authorization: Bearer`、`X-Nomad-Token` 或 SSE 用的 `?token=`）。Token 首次啟動時產生於 `~/.nomad/daemon-token`（權限 0600），可用 `NOMAD_DAEMON_TOKEN` / `NOMAD_DAEMON_TOKEN_FILE` 覆寫。
- **移除 `Access-Control-Allow-Origin: *`**：僅反射 loopback 來源（`127.0.0.1` / `localhost` / `[::1]`），外部網站來源一律 403，杜絕任意網頁跨站呼叫本地 API。
- **DNS Rebinding 防護**：檢查 `Host` 標頭，非 loopback 主機名稱一律拒絕。
- **Local Model SSRF 防護**：`/api/local-model/probe|chat` 的 `host` / `endpoint` 參數限制為 loopback 位址。
- Dashboard 由閘道提供時自動注入 Token，`fetch` / `EventSource` 呼叫無需修改；`/api/probe` 與 `/dashboard` 維持免驗證。
- 命令列呼叫範例：`curl -H "Authorization: Bearer $(cat ~/.nomad/daemon-token)" http://127.0.0.1:8765/api/status`
- **Dashboard Token 外洩修正**：`/dashboard` 的 HTML 內嵌 Token，但先前仍回 `Access-Control-Allow-Origin: *`，任何網站都能跨站讀取並取得 Token。現在 dashboard 路由不給任何 CORS 授權，並加上 `Cross-Origin-Resource-Policy: same-origin` 與 `X-Frame-Options: DENY`；只有不含 Token 的 `/api/probe` 保留 `*`。
- **`?token=` 只限 SSE**：網址參數形式的 Token 只在 `GET /api/events` 接受（EventSource 無法帶 header），其他端點一律要用 header，避免 Token 出現在 log 或瀏覽紀錄。
- **`~/.nomad` 私有檔權限**：`roster.json`（對話 URL）、`rooms.json`（逐字稿）、任務與排程檔、`daemon.pid` / `daemon.log` 改為 0600，新建的資料夾為 0700。
- **Desktop `/api/debug/eval`、`/api/debug/inspect-platform` 預設關閉**：前者會在已登入的 ChatGPT / Claude / Gemini 等分頁執行任意 JavaScript，持有 Token 者即可讀取對話或冒用登入狀態。現僅在開發模式（`!app.isPackaged`）或設定 `NOMAD_DEBUG_ENDPOINTS=1` 時提供，否則回傳 404。
- **Drive 同步目錄不再由 HTTP 呼叫端決定**：Daemon 與 Desktop Bridge 的 `/api/sync/drive/push|pull|status` 忽略 `targetDir` / `sourceDir` / `?dir=`，改用自動偵測的 Google Drive 資料夾（Desktop 另可使用設定中的 `driveSync.customPath`），杜絕寫入任意目錄、以任意 JSON 覆寫本機工作區與探測目錄是否存在。App 內的 IPC 呼叫不受影響。
- **MCP `read_file` / `list_directory` 路徑白名單強制執行**：`McpGateway` 的 `allowedPaths` 先前從未被檢查，任何持有 Token 者可透過 `POST /api/mcp/call` 讀取任意檔案。現以 `fs.realpathSync` 正規化路徑（防 `..` 與 symlink 逃逸，不存在的路徑以最近的既有上層目錄解析），僅允許落在白名單根目錄內的路徑，否則回傳 `MCP_TOOL_EXECUTION_FAILED_002`。
- **MCP 預設白名單收窄**：預設由「工作目錄 + 整個家目錄」改為僅工作目錄（若工作目錄為檔案系統根目錄，例如從 Finder 啟動的打包版 App，則不開放任何路徑）；打包版 Desktop 改用 App 專屬的 `<userData>/workspace/`（自動建立），內建 MCP 自檢因此可正常運作。相對路徑以第一個白名單根目錄為基準解析。可用 `NOMAD_MCP_ALLOWED_PATHS`（以 `:` 分隔，Windows 為 `;`）明確指定並覆寫上述預設。`~/.ssh`、`~/.aws`、`~/.gnupg`、`~/.nomad`（含閘道 Token）即使位於白名單內也一律拒絕。

### 🐛 修復 (Fixed)

- **Studio「開啟 Dashboard」按鈕與 Bot 提示點了沒反應**：preload 提供了 `openExternal`，但 main process 從未註冊 `nomad:open-external`，呼叫一律失敗。現在已註冊，只接受 http(s) 網址。
- **明亮主題啟動時閃黑**：視窗原本寫死底色 `#0f172a`，`index.html` 也要等設定 IPC 回來才套主題。現在視窗以已存主題的底色建立，並以 `?bg=&mode=` 讓第一幀就用正確底色；執行中切換主題也會同步更新視窗底色（`src/window-theme.js`）。
- **網頁版注入失敗不再空等**：注入腳本回傳 `{ ok: false }`（例如找不到輸入框）時，任務會立刻失敗並附上原因，不再等滿 180 秒。
- **Claude 繁中介面送出**：辨識「傳送訊息」按鈕；先前只認 Send／發送／发送，繁中介面下文字填入後不會送出。
- **`bots-capture-check.mjs` 經 symlink 路徑執行時沒有任何動作**：改用實際路徑判斷是否為進入點。
- **派給網頁版 AI 的任務一律以假產出完成**：`TaskRunner` 讀 `orchRes?.text`，但 Studio 回傳的是各平台的送達結果，而且不會等 AI 回覆，所以任務產出永遠是 `"Delegated to webview"`；bridge 測試的 mock 格式也與實際不符。現改為「送出 → `orchestrator.awaitSettled` 等待回覆」，拿到 AI 的實際回覆；等不到或回覆為空時，任務判為失敗。回歸紀錄見 `.github/docs/regressions/desktop-orchestrator.md`。

- **Dashboard 任務看板整段腳本無法執行**：43 行 HTML 字串遺失跳脫字元（`\'` / `\"`）導致 SyntaxError，任務卡片、詳情 Modal 與排程清單全部失效；新增 inline script 語法回歸測試。

- **Desktop Bridge 任務 API 全部 500**：`GET /api/tasks` 等 3 條路由使用未定義的 `url` 變數，桌面版獨立模式的任務看板無法載入。
- **Daemon `/api/local-model/chat` 永遠 500**：呼叫了不存在的 `client.chat()`（應為 `chatCompletion()`）；`LocalModelClient` 也忽略呼叫端傳入的 `host` / `port`，現在會依此組出 endpoint。
- **Desktop 抽屜切換 `ReferenceError`**：`onToggleDrawer` 使用未宣告的 `drawerOpen` 變數。
- **指派給 local-model（LM Studio）Agent 的任務一律失敗**：`TaskRunner` 呼叫不存在的 `localModelClient.chat()`（應為 `chatCompletion()`），token 數也讀錯欄位。
- **桌面版指派給網頁版 AI（Claude、ChatGPT…）的任務一律失敗**：Bridge 以 `(platform, prompt)` 呼叫 `onDispatchPrompt`，但 main.js 預期 `{ prompt, targets }`，導致 `targets.join` 丟出 `TypeError`。
- **桌面版 IPC 在 SessionManager 初始化前被呼叫時崩潰**：drive-sync push / pull 改為回傳 `SESSION_MANAGER_NOT_READY`。
- **以 `{ text }` 物件派發提示詞時，網頁版 AI 收到 `[object Object]`**；工作區摘要更新誤寫入不存在的 `prompt` 欄位（應為 `promptSnippet`）。
- **空的 Agent 名單時 `findBestAgentForSkills` 回傳空物件**：改為回傳 `ROSTER_AGENT_NOT_FOUND_001`。
- **CLI `nomad-daemon probe` 失敗時崩潰**、`/api/status` 在探測失敗時回傳 `microservices: undefined`。
- **根目錄 4 個失敗測試**：上游 Voyager 的 CI / release 測試改為依其實際讀取的檔案（`pr-gate.yml`、`release.yml`、`deploy-docs.yml`、`sponsors.yml`）決定是否執行，不再因本專案有自己的 `.github/workflows` 而誤跑；腳本邏輯測試照常執行。

### ♻️ 重構 (Changed)

- **Studio 第六個分頁改為 Microsoft Copilot**：取代 DeepSeek，網址為登入後的聊天頁 `m365.cloud.microsoft/chat`。Copilot 的輸入框是 Lexical 編輯器，送出前會確認框內確實是這次的提示詞（會取代殘留文字），並以新的提問泡泡或停止鈕確認已送出；擷取最後一則 `markdown-reply`。舊設定中的 `deepseek` 會自動換成 `copilot`。
- **`@nomad/core` 型別合約改為自動產生**：移除漂移嚴重的手寫 `index.d.ts`（59 個 export 中 24 個、67 個錯誤碼中 29 個缺漏），改以 JS 原始碼的 JSDoc 為唯一來源，由 `tsc` 產生 `packages/core/types/`。daemon、desktop、dashboard 以 `checkJs` + `strictNullChecks` 對其做型別檢查；CI 新增 `typecheck:packages` 與 `types:check`（產生結果與 commit 內容不一致即失敗）。
- **Dashboard 單一來源**：移除 `packages/desktop/src/dashboard-fallback.html` 重複副本與兩份重複的 static handler，Daemon 與 Desktop Bridge 統一透過 `@nomad/dashboard` 套件（`serveDashboard` / `findDashboardPath`）提供頁面；Electron 打包時隨 `node_modules/@nomad` 一併收錄。

- **統一使用 npm 作為套件管理器**：`packageManager` 由 `bun@1.3.12` 改為 `npm@11.19.1`（與 lockfile、CI、文件一致；electron-builder 打包亦改以 npm 解析 workspace 依賴）。原本以 bun 執行的 npm scripts 改用 `node` / `npm run`，TS 維護腳本（`plugin:check`、`plugin:new`、`catalog:build`）改用新增的 `tsx` devDependency 執行；僅 `verify:katex-export`（使用 `Bun.build`）仍需 Bun。移除子套件中無效的 `desktop/package-lock.json`、`gemini-nexus/package-lock.json`、`claude-voyager/yarn.lock`。

- **型別檢查收緊為 `strict`**：`@nomad/core`、`@nomad/daemon`、`@nomad/dashboard`、desktop 全部開啟完整 `strict`（含 `noImplicitAny`）；desktop 新增 `Workspace`、`WorkspaceTurn`、`PromptAttachment`、`OrchestrationTurn` 等型別。新增 `Task`、`Agent`、`Schedule`、`ServiceProbeResult` 等實體型別，產生的型別中 `any` 由 92 處降至 5 處、`Object` 清零。
- **微服務探針單一來源**：`packages/daemon/src/prober.js` 與 `packages/desktop/src/prober.js` 兩份完全相同的副本合併為 `@nomad/core` 的 `probePort` / `probeAllServices`；`@nomad/daemon` 對外的同名 export 不變（改由 core 轉出）。

### 🗑️ 移除 (Removed)

- **DeepSeek 支援**：擴充功能移除 DeepSeek 平台（`chat.deepseek.com` 站點設定、5 個外掛：時間軸、閱讀寬度、Vim 輸入、公式複製、程式碼換行）、側邊欄節點、logo 與各語系文字；gemini-nexus 移除 DeepSeek API provider。已選 DeepSeek API 的設定會退回預設 provider（Gemini Web）。Studio 的第六個分頁改為 Microsoft Copilot（另一個 PR）。
- **`packages/gemini-voyager` 上游快照**：此為上游 Voyager v1.9.0（+17 commits）的未修改快照，根目錄 `src/` 已是其超集且無任何建置 / 測試使用（35MB、1688 檔、約 33 萬行）。改以 `voyager-upstream` git remote 追蹤上游，同步方式見 `docs/ARCHITECTURE.md`；subtree 匯入歷史仍保留於 git log。
- **根目錄 vitest 不再掃描 `.claude/**`**：該處的 agent / 編輯器 worktree 是整份 repo 的副本，會被重複收集而產生假失敗。
- **根目錄 vitest 不再掃描 `packages/**`**：子套件各有自己的測試執行器，先前被根目錄 vitest 誤收而產生 76 個假失敗檔案。

### 🤖 專案里程碑：對話紀錄全文檢索與語義標籤過濾、ChatGPT 專注模式預設與 macOS 原生透明選單列圖標 (Full-Text Search, Focus Startup & macOS Transparent Tray)

全新推出工作區歷史對話內容全文搜尋與 8 大工程語義標籤過濾系統，預設啟用 ChatGPT 單欄專注模式並採用延遲載入技術顯著降低系統開銷，並重構 macOS 狀態列圖標符合 Apple HIG 模板遮罩規範。

### 🚀 新增功能 (Added)

- **對話紀錄全文檢索與標籤多維度過濾系統 (`SessionManager.searchWorkspaces`)**：
  - **即時模糊全文搜尋**：支援對話標題、正文歷史訊息、使用者問答與標籤的即時不分大小寫全文比對。
  - **8 大工程語義標籤過濾**：嚴格對齊工程分類標準（`功能`, `修復`, `設計`, `優化`, `文件`, `探索`, `研究`, `發布`），支援快速點擊按鈕多選篩選與會話計數徽章。
  - **高亮匹配與計數反饋**：搜尋欄即時呈現搜尋匹配筆數與無結果友善指引。
- **ChatGPT 預設第一主頁面與單欄專注低負載啟動 (`Focus Mode & Lazy Loading`)**：
  - 應用程式啟動時預設以 **ChatGPT 單欄專注 (Focus)** 模式呈現，避免一次性初始化四大引擎造成的記憶體與 CPU 突波。
  - 其他平台（Claude、Gemini、Grok）實施**延遲按需載入 (Lazy Loading)**，於使用者主動切換版面時才平滑喚醒，啟動時間與資源消耗減少超過 60%。
- **macOS 選單列原生透明鏤空羅盤圖標與 Retina @2x 支援 (`trayTemplate.png`)**：
  - 採用 Apple Human Interface Guidelines 規範的 `trayTemplate.png` (22×22 pt) 與 `trayTemplate@2x.png` (44×44 px)。
  - 徹底解決原先 100% 不透明點陣圖被 macOS 反白為實心純白色塊（■）的缺陷，支援深色模式與淺色模式自動反色與平滑抗鋸齒。
  - 自動納入 `electron-builder` 的打包資源配置，確保發布版本完備無缺。

---

## [1.3.0] - 2026-10-03

### 🤖 專案里程碑：Nomad AI Studio 獨立桌面超級工作站與四大 AI 同屏同步提問 (Nomad AI Studio Workstation & 4-AI Prompt Sync)

全新推出基於 Electron 40 的獨立桌面端（`packages/desktop`），正式實現 Google Gemini、Anthropic Claude、OpenAI ChatGPT 與 xAI Grok 四大 AI 的全螢幕同屏聚合工作台與跨平台一鍵並發同步提問。

### 🚀 新增功能 (Added)

- **Nomad AI Studio 獨立桌面超級工作站 (`packages/desktop`)**：
  - 基於 Electron 40 與現代 `WebContentsView` 構建高性能同屏聚合工作站，打破多標籤頁手動切換的認知負擔。
  - **動態多視窗版面**：支援 Quad（四分割九宮格對比）、Dual（雙欄並排對話）與 Focus（單欄專注）三大版面秒級無縫切換。
  - **跨 AI 一鍵並發同步提問 (Concurrent Prompt Dispatcher)**：底部全域統一輸入框，選取目標 AI 引擎（預設全選），一鍵將同一題目同步派發並自動觸發提交。
  - **四大 AI 專屬注入適配器 (Platform Injector Pipeline)**：
    - **Claude**：ProseMirror 富文本游標定位與發送按鈕觸發。
    - **ChatGPT**：`#prompt-textarea` 聚焦、PointerEvent/MouseEvent 組合事件序列與 Enter 鍵發送。
    - **Google Gemini**：突破 Google CSP **Trusted Types (`TrustedHTML`)** 限制，全原生 DOM 節點工廠安全注入；精確鎖定 Quill `<p>` 游標，配合 Angular 變更檢測階梯式重試（150ms/400ms/700ms）。
    - **xAI Grok**：適配繁中語系 Placeholder、多面積可視區域智能鎖定主輸入框，調用 React 18 原生原型鏈 Setter（`HTMLTextAreaElement.prototype.value`）與 `setRangeText`，支援 Form `requestSubmit` 與動態 Lucide 發送箭頭按鈕點擊。
  - **零信任本地會話持久化**：獨立本地 Session 存儲於 `~/Library/Application Support/nomad-desktop`，一次登入永久保持，完全無中繼伺服器介入。
  - **macOS 原生應用程式與 Retina 圖示**：已安裝雙重本地原生 App（`/Applications/Nomad AI Studio.app` 及 `~/Desktop/Nomad AI Studio.app`），並可於專案根目錄執行 `npm run desktop` 或 `npm run desktop:dev` 開發模式。

---

## [1.2.0] - 2026-10-02

### 🤖 專案里程碑：xAI Grok 官方深度適配與四大 AI 雲端同步中樞 (Grok Platform Support & 4-Platform Sync)

正式將 xAI Grok (`grok.com` / `x.com/i/grok`) 納入一級旗艦核心支援平台，達成 Google Gemini、Anthropic Claude、OpenAI ChatGPT 與 xAI Grok 四大 AI 的全方位階層樹狀管理與 Google Drive 雲端雙向同步。

### 🚀 新增功能 (Added)

- **xAI Grok 專屬側邊欄資料夾管理中樞 (`GrokFolderManager`)**：
  - 自動偵測並掛載於 Grok 官方歷史紀錄導航欄頂端，支援新增資料夾、重命名、刪除與樹狀展開。
  - 對話列表項目自動注入專屬科技藍 (`#1D9BF0`) 資料夾歸檔按鈕，並支援 HTML5 原生拖曳（Drag-and-Drop）歸檔。
  - 自動攔截 Grok SPA 路由切換（`popstate` / `pushState` / `replaceState`）與 `/chat/` / `/c/` 對話識別碼解析。
- **Grok 專屬科技藍 Nomad Super Orb (`GrokFloatBall`)**：
  - 於 Grok 頁面掛載科技藍浮動中樞，支援任意拖曳位置記憶與輸入框自適應錨定。
  - 整合通用提示詞庫中樞與 `/` 斜線命令動態變數填寫。
- **Multi-AI 跨平台總覽樹正式支援 Grok (`MultiAISidebarTree`)**：
  - 將 Grok 節點由規劃中正式升格為實時動態樹狀節點，即時統計 Grok 歸檔會話數量。
  - 支援同平台快速跳轉與跨分頁跳轉喚起。
- **Google Drive 四大平台雲端雙向同步中樞 (`GoogleDriveSyncService`)**：
  - 實作 Grok 獨立子目錄隔離同步：`Nomad Workspace Data/Grok/grok-folders.json`。
  - 新增 `nomad.sync.uploadGrok` 與 `nomad.sync.downloadGrok` 背景通訊端點。
  - 升級 `nomad.sync.syncAll` 總控路由，實現四大平台（Gemini / Claude / ChatGPT / Grok）雲端資料並行下載與合併。
  - 在 Options / Popup 雲端同步設定介面打造 4 欄位即時狀態總覽儀表板，獨立呈現各平台最新上傳與下載時間戳。
- **品質加固與排版修復 (Quality & Bug Fixes)**：
  - **Grok 側邊欄排版防腐與佈局隔離加固 (Grok Sidebar Layout Stabilization)**：
    - 修復 `GrokFolderManager` 在側邊欄尚未就緒時回退渲染至 `document.body` 導致頁面頂部 100% 寬度橫幅錯位的問題，建立嚴格 `if (!portalContainer) return null;` 門禁防線。
    - 升級 `findGrokNav` 支援 Shadcn UI 核心架構（`[data-sidebar="sidebar"]`、`[data-sidebar="content"]`）與多語言側邊欄語意標籤偵測（`聊天`、`Chats`、`對話`、`專案`）。
    - 增加 `offsetWidth <= 420px` 側邊欄寬度嚴格約束，排除任何全幅頂部導航列被誤判為注入錨點。
    - 精確錨定於 Grok 側邊欄「聊天 (Chats)」列表正上方，與上方「專案」及下方「歷史對話」自然無縫嵌合。
    - 在 `grok/style.css` 中將 `#nomad-grok-root` 設置為 `position: fixed; width: 0; height: 0; pointer-events: none; overflow: visible;`，徹底物理隔離，杜絕任何主畫面版面流擠壓。
  - 修正 `GoogleDriveSyncService` 中 ChatGPT 與 Gemini 上傳時狀態時間戳寫入的 key 鍵值問題。
  - 增補 Grok 專屬單元測試與雙向合併測試，全專案 416 個測試檔案（4,130 項測試 100% 通過）。

---

## [1.1.0] - 2026-10-01

### 🤖 專案里程碑：OpenAI ChatGPT 官方深度適配 (ChatGPT Platform Support)

正式將 OpenAI ChatGPT (`chatgpt.com` / `chat.openai.com`) 升級為 Nomad AI Workspace 的一級核心支援平台，達成 Gemini、Claude、ChatGPT 三大主流 AI 的無界遊牧體驗。

### 🚀 新增功能 (Added)

- **ChatGPT 側邊欄樹狀資料夾 (`ChatGPTFolderManager`)**：
  - 支援在 ChatGPT 官方歷史導航欄掛載 Nomad 資料夾系統，支援建立、命名、刪除與層級展開。
  - 對話列表項目自動注入歸檔按鈕，並全面支援 HTML5 原生拖曳（Drag-and-Drop）歸檔。
  - 自動偵測系統與頁面深色/淺色主題 (`html.dark`)。
- **ChatGPT 專屬翡翠綠 Nomad Super Orb (`ChatGPTFloatBall`)**：
  - 右下角懸浮中樞採用 OpenAI 官方翡翠綠微光 (`#10A37F`)，支援任意拖曳位置記憶。
  - 左鍵一鍵喚起通用提示詞庫中樞與 `/` 斜線命令。
  - 右鍵或設定鈕展開多平台工作空間總覽彈窗。
- **Multi-AI 總覽樹實時聯動 (`MultiAISidebarTree`)**：
  - ChatGPT 節點由展示佔位符正式升級為實時動態樹狀節點。
  - 顯示當前歸檔對話統計、即時折疊/展開，並於 ChatGPT 頁面自動顯示「目前」標籤。
- **Google Drive 雲端同步擴充 (`GoogleDriveSyncService`)**：
  - 支援將 ChatGPT 資料夾同步至 Google Drive `Nomad Workspace Data/ChatGPT/chatgpt-folders.json`。
  - 新增 `nomad.sync.uploadChatGPT` 與 `nomad.sync.downloadChatGPT` 背景通訊端點。

---

## [1.0.0] - 2026-09-30

### 🧭 專案里程碑：Nomad AI Workspace 正式發布 (Official Release)

首個正式全方位跨 AI 平台增強套件，無縫整合 Google Gemini、Anthropic Claude、OpenAI ChatGPT 與 xAI Grok，落實「遊牧無界，安全歸巢 (Roam Freely, Nest Safely)」的本地優先哲學。

### 🚀 新增功能 (Added)

- **多 AI 階層側邊欄樹狀視圖 (`MultiAISidebarTree`)**：
  - 支援在 Gemini 與 Claude 官方頁面中掛載跨平台樹狀視圖。
  - 具備各平台官方代表色彩徽章（Gemini 藍、Claude 赤銅、ChatGPT 綠、Grok 天藍、DeepSeek 靛藍）。
  - 支援資料夾自訂顏色、多層巢狀階層以及對話拖曳歸檔。
  - 支援同平台 SPA 無刷新快速跳轉與跨平台帶標籤（↗️）新分頁一鍵導航。
- **Google Drive 方案 A 實體子目錄分離備份 (`GoogleDriveSyncService`)**：
  - 建立專屬雲端根目錄 `Nomad Workspace Data/`。
  - 實作實體子目錄分區隔離：`Gemini/`、`Claude/`、`ChatGPT/`、`Shared/`。
  - 支援單一 OAuth 2.0 Client ID 跨端雙向同步，徹底解決多標籤頁併發寫入覆蓋問題。
  - 提供「智能合併 (Merge)」與「覆蓋還原 (Overwrite)」雙重同步機制。
  - 支援自訂 Google Cloud OAuth Client ID，達成零信任隱私與私有直連。
- **跨平台通用提示詞庫 (Universal Prompt Manager)**：
  - 內建輸入框 `/` 斜線命令觸發器 (Slash Prompts)，即時模糊搜尋提示詞。
  - 支援動態模板變數填寫彈窗 (`{{變數名稱}}`)。
  - 支援提示詞置頂釘選 (Pinning)、星標收藏與多標籤分類 (Tags)。
  - 整合單一多功能浮動球 **Nomad Super Orb**，一鍵喚起提示詞面板與工具列。
- **對話時間軸與極速快捷鍵 (Timeline & Shortcuts)**：
  - 內建 Vim 風格單鍵導航：`j`（下一輪）、`k`（上一輪）、`gg`（開頭）、`GG`（結尾）。
  - 對話發送防呆：`Cmd/Ctrl + Enter` 發送，支援等待檔案上傳完畢自動發送。
  - 聊天輸入框支援可選之 Vim 輸入模式。
- **現代科研排版與多重格式匯出**：
  - 完美渲染 KaTeX / LaTeX 數學公式。
  - 內建 Mermaid 流程圖、WaveDrom 數位邏輯時序圖與 ECharts 互動圖表。
  - 支援一鍵將對話乾淨匯出為純 Markdown (`.md`)、PNG 圖片或高解析度 PDF。

### 🛡️ 效能與穩定性 (Performance & Stability)

- **擴充套件上下文失效防護**：優化 `folderViewHarness` 與 `usageObserverLoader`，在套件重新載入或熱更新時優雅抑制 `Extension context invalidated` 錯誤。
- **主題色彩對比強化**：修正深淺色模式切換時標籤文字對比不足與淺色主題外洩問題。
- **多瀏覽器原生建置管線**：支援 Chrome、Edge、Firefox 與 Safari (含 macOS iCloud Drive 備份支援) 的全套自動化編譯指令。

---

> 如需查看更早期的開發歷程，請參閱各版本詳細筆記：[版本歷史筆記清單](src/pages/content/changelog/notes/)。
