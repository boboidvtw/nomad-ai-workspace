<p align="right">
  <a href="USER_GUIDE.md">繁體中文</a> | <b>English</b>
</p>

# 📖 Nomad AI Workspace User Guide & Tutorial

Welcome to **Nomad AI Workspace**! A local-first, zero-trust browser enhancement suite purpose-built for intensive multi-AI users. This guide walks you through every core capability and power-user workflow step-by-step.

---

## 📑 Table of Contents

1. [Hierarchical Multi-AI Sidebar](#1-hierarchical-multi-ai-sidebar)
2. [Universal Prompt Manager & Nomad Super Orb](#2-universal-prompt-manager--nomad-super-orb)
3. [Keyboard Shortcuts & Vim Mode](#3-keyboard-shortcuts--vim-mode)
4. [Conversation Timeline & Highlights](#4-conversation-timeline--highlights)
5. [Rich Typography, Diagram Rendering & One-Click Export](#5-rich-typography-diagram-rendering--one-click-export)
6. [Cross-Platform Cloud Sync & Preferences](#6-cross-platform-cloud-sync--preferences)
7. [How to Reload After Updates](#7-how-to-reload-after-updates)

---

## 1. 🗂️ Hierarchical Multi-AI Sidebar

Nomad AI Workspace automatically mounts into the native web interfaces of your frontier AI platforms (**Google Gemini**, **Anthropic Claude**, **OpenAI ChatGPT**, and **xAI Grok**), delivering a unified cross-platform folder categorization tree.

### 1.1 Sidebar Expansion & Collapse

- At the top of each platform native sidebar, you will find the **Nomad Workspace** tree navigation header.
- Click the collapse toggle (`▶` / `▼`) next to each platform name to expand or collapse its conversation tree.
- Each supported platform is equipped with its official brand color badge and logo:
  - 🔵 **Google Gemini** (`#1a73e8` Classic Azure)
  - 🟠 **Anthropic Claude** (`#cc785c` Warm Terracotta)
  - 🟢 **OpenAI ChatGPT** (`#10a37f` Emerald Green)
  - ⚪ **xAI Grok** (`#1D9BF0` Sky Tech Blue)

### 1.2 Folder Creation & Nested Organization

1. **Create New Folders**:
   - Click the **"+"** button or **Add Folder** action in the folder manager header.
   - Enter a descriptive folder name (Emoji friendly, e.g. `💻 Architecture`, `📝 Research`, `🎨 UI Design`).
   - Assign custom color accents (Red, Orange, Yellow, Green, Blue, Purple, Zinc) for rapid visual scanning.
2. **Multi-Level Nested Tree**:
   - Organize complex projects into deep hierarchies by dragging subfolders inside parent folders.
3. **Drag-and-Drop Archiving**:
   - Hold and drag any conversation item from the native history list directly into a target folder.
   - Each conversation belongs to an organized category while retaining instant drag-and-drop relocation.

### 1.3 Zero-Latency Cross-Platform Navigation

- **In-Platform Switching**: Clicking a conversation from the active platform performs instant client-side SPA navigation without full page reloads.
- **Cross-Platform Jump**: Clicking a conversation belonging to another AI platform (indicated by the ↗️ external link icon) automatically opens or focuses that conversation in a dedicated browser tab.

### 1.4 xAI Grok (grok.com) Integration & Layout Guide

1. **Automatic Injection & Precise Sidebar Anchoring**:
   - Visiting [grok.com](https://grok.com/) automatically injects the tech-blue (`#1D9BF0`) **Nomad Folders** and **Nomad Workspace** tree into Grok native Shadcn sidebar, nestled neatly between "Projects" and "Chats".
   - The root DOM container is strictly isolated with fixed zero-dimension coordinates (`position: fixed; width: 0; height: 0; pointer-events: none;`), ensuring it never overflows, stretches across the top of the viewport, or pushes the Grok chat interface down.
2. **Conversation Archiving**:
   - Hovering over any conversation in Grok chat history reveals Nomad folder icon button. Click to assign to any folder, or use native HTML5 drag-and-drop.
3. **Cloud Backup & 4-Platform Sync**:
   - Click the ☁️ icon in the Nomad header to instantly upload Grok folder tree to Google Drive (`Nomad Workspace Data/Grok/grok-folders.json`).
   - Use the extension popup **Sync All Platforms** button to perform concurrent bidirectional sync across Gemini, Claude, ChatGPT, and Grok.
4. **Sidebar Collapse Coordination**:
   - Toggling Grok sidebar collapse button smoothly folds Nomad folders alongside the native navigation.

---

## 2. ⚡ Universal Prompt Manager & Nomad Super Orb

Prompts represent the crown jewels of high-leverage AI workflows. Nomad provides a universal, cross-platform prompt vault: craft a prompt once on Claude, and recall it instantly on Gemini, ChatGPT, or Grok.

### 2.1 Trigger Methods

- **Method A (Nomad Super Orb)**:
  - The flagship floating orb hovers in the bottom-right corner with concentric activity rings displaying 5-hour and 7-day quota usage countdowns.
  - Click the orb to summon the prompt manager overlay.
- **Method B (Composer Anchor Button)**:
  - Injected directly beside the native chat composer input.
- **Method C (Slash Command `/`)**:
  - Simply type `/` into any chat input to trigger live autocomplete.

### 2.2 Live Slash Command Matching (`/`)

1. Type `/` in the composer, followed by any keyword (e.g., `/code`, `/trans`, `/review`).
2. The dropdown immediately filters matching prompts from your personal library.
3. Use the **Up/Down arrow keys (`↑` / `↓`)** to navigate and press **`Enter`** to insert.
4. Press **`Esc`** at any time to dismiss the menu.

### 2.3 Dynamic Variable Templates (`{{variable}}`)

- Prompts support mustache template syntax: `{{variable_name}}`.
- **Example Prompt**:
  ```markdown
  Act as a senior {{role}}. Please analyze the following {{task_objective}}:
  {{content_to_analyze}}
  ```
- Selecting this prompt displays an interactive **Variable Fill-In Modal**, listing all required inputs with auto-focus.
- Click **Insert** to generate the finalized prompt directly into the chat input.

### 2.4 Tags & Pinning

- **Pinning (📌)**: Pin mission-critical prompts to always keep them at the top of your quick-recall list.
- **Tags (#)**: Organize templates with custom tags (e.g., `#dev`, `#writing`, `#audit`, `#reasoning`). Click any tag in the header filter bar for instant filtering.

---

## 3. ⌨️ Keyboard Shortcuts & Vim Mode

Nomad AI Workspace includes a full suite of keyboard shortcuts and optional Vim navigation.

### 3.1 Timeline Navigation Shortcuts

When browsing conversations (cursor outside text inputs):

| Shortcut | Description          | Remarks                                                         |
| :------- | :------------------- | :-------------------------------------------------------------- |
| `j`      | **Next Message**     | Smoothly scrolls to the next response                           |
| `k`      | **Previous Message** | Smoothly scrolls to the previous turn                           |
| `g` `g`  | **First Message**    | Double-press `g` to return to top                               |
| `G` `G`  | **Latest Message**   | Double-press `G` (or `Shift + g`) to scroll to the latest reply |

> 💡 **Input Protection**: When focused inside textareas, input fields, or during IME composition, single-key navigation is automatically suppressed to protect regular typing.

### 3.2 Submission & Editing Shortcuts

- **`Cmd + Enter` (macOS) / `Ctrl + Enter` (Windows/Linux)**:
  - Sends the message immediately. If images or files are actively uploading, Nomad waits until upload completion before dispatching, preventing blank messages.
- **`Shift + Enter`**: Inserts a newline inside the composer.
- **`Esc`**: Dismisses active modals, slash command menus, or leaves input focus.

### 3.3 Vim Input Mode

- Enable **"Chat Input Vim Mode"** in extension settings.
- Supports standard modal transitions:
  - `i` / `a`: Enter Insert mode.
  - `Esc`: Return to Normal mode.
  - Normal mode motions: `h`, `j`, `k`, `l`, `w`, `b`, `0`, `$`, and operators `dd`, `dw`, `x`.

---

## 4. ⏱️ Conversation Timeline & Highlights

Deep exploratory sessions often span dozens of turns. Nomad provides visual timeline navigation and highlight annotations.

### 4.1 Visual Timeline

- Minimalist visual dots along the screen margin represent each conversation turn.
- Hover over any dot to preview a tooltip summary of that turn prompt.
- Click any dot to smoothly teleport to that response.

### 4.2 Starred Bookmarks & Highlighter

- Every AI response features a micro-action toolbar:
  - ⭐ **Star Message**: Save crucial responses into your local starred vault.
  - 🖍️ **Text Highlighter**: Highlight selections inside AI responses with color-coded markers, backed up to Google Drive.
  - 📋 **Copy Markdown / Quote Reply**: Extract clean markdown or initiate targeted blockquotes.

---

## 5. 📊 Rich Typography, Diagram Rendering & One-Click Export

Nomad AI Workspace bundles client-side scientific typography and diagram visualization engines:

- **KaTeX / LaTeX Math**: Renders multi-line matrices, calculus derivations, and quantum equations with one-click LaTeX source copying.
- **Mermaid Diagrams**: Renders interactive Flowcharts, Sequence Diagrams, Gantt charts, Git Graphs, and C4 Architecture models in real-time.
- **WaveDrom Digital Timing**: Hardware engineer timing wave visualization directly in chat.
- **ECharts Interactive Visuals**: Automatically renders AI-generated JSON data as bar, line, and pie charts.
- **Versatile Export Formats**:
  - Export clean **Markdown (`.md`)** files stripped of DOM clutter.
  - One-click export to high-resolution **PNG images** or formatted **PDFs**.

---

## 6. ⚙️ Cross-Platform Cloud Sync & Preferences

Open the Nomad control center via the extension icon in your browser toolbar:

- **Google Drive 4-Platform Sync**:
  - Connect your personal Google account to enable physical subdirectory segregation:
    - `Nomad Workspace Data/Gemini/gemini-folders.json`
    - `Nomad Workspace Data/Claude/claude-folders.json`
    - `Nomad Workspace Data/ChatGPT/chatgpt-folders.json`
    - `Nomad Workspace Data/Grok/grok-folders.json`
  - Real-time 4-column dashboard displays exact upload and download timestamps for each platform.
- **Zero-Trust Privacy**:
  - Data synchronizes strictly between your local browser and your personal Google Drive via OAuth 2.0 without intermediary servers.
- **Appearance & Layout**:
  - Toggle between dark, light, or system themes.
  - Adjust sidebar width, line height, and bubble spacing.
- **Backup & Restore**:
  - Export a full standalone JSON backup file encompassing all 4 platforms, starred messages, and custom prompts at any time.

---

---

## 7. 🖥️ Nomad AI Studio Standalone Desktop Workstation

Beyond browser extensions, Nomad AI Workspace offers a native standalone desktop application built on Electron 45 — **Nomad AI Studio**, engineered for professionals requiring high-frequency multi-AI concurrent prompt dispatching and side-by-side comparison.

### 7.1 Dynamic Multi-View Layouts

Toggle between layouts or customize visible engines with header controls and chips:

- **Quad (4-Split Grid)**: Displays Claude, ChatGPT, Gemini, and Grok on a single screen simultaneously.
- **Triple (3-Column Split)**: Three equal columns for tripartite cross-checking.
- **Dual (2-Column Side-by-Side)**: Side-by-side comparison, supporting **4:6 / 5:5 / 6:4** split ratios.
- **Focus (Single Column)**: Full-width view dedicated to one AI engine for distraction-free deep work.
- **Dynamic Platform Chips**: Freely toggle Claude, ChatGPT, Gemini, and Grok chips on/off to customize active panels.

### 7.2 Independent Per-Platform Zoom Controls

- Click **"🔍 Zoom"** in the top bar to open the zoom control popover.
- Individually set zoom factor (50% ~ 200%) for Claude, ChatGPT, Gemini, and Grok.
- Provides `+`, `-` fine adjustments, **"Reset 100%"**, and **"Global Quick Zoom (85% / 100% / 115%)"**.
- Zoom preferences are automatically persisted locally.

### 7.3 Global Shortcut & System Tray Resident (Transparent Apple HIG Icon)

- **⚡ Global Summon Shortcut**: Press `Cmd + Shift + Space` (Windows: `Ctrl + Shift + Space`) to summon or hide the workstation from any app or workspace.
- **🍎 Native Transparent macOS Menu Bar Tray Icon**: Brand-new Apple HIG-compliant stencil icon (`trayTemplate.png` and `@2x` Retina) with 100% transparency, automatically inverting between macOS Dark and Light modes.
- **Right-Click Tray Menu**: Right-click the tray icon to quickly switch layouts (Focus / Dual / Triple / Quad), adjust global zoom, check local bridge status, toggle launch-at-login, or quit completely.
- **Background Resident**: Closing the window minimizes to tray, keeping your sessions alive.

### 7.4 Local Sync Bridge API

Built-in zero-dependency local HTTP RPC & SSE streaming bridge listening on `http://127.0.0.1:8765` (loopback only):

- **Health & Status**: `GET /api/status` (layout, active platforms, zoom factors, orchestrator state, window visibility).
- **Remote Prompt Dispatch**: `POST /api/prompt` (`{"prompt": "...", "targets": ["claude", "chatgpt"]}`).
- **Remote Layout & Zoom**: `POST /api/layout`, `POST /api/zoom`.
- **Window Summon**: `POST /api/window` (`{"action": "show"}`).
- **Orchestration RPC**: `POST /api/orchestration/start`, `/pause`, `/resume`, `/stop`, `GET /api/orchestration/status`.
- **Nomad Dashboard Integration**: Seamlessly monitored and triggered via Nomad Dashboard.

### 7.5 Multi-AI Autonomous Orchestration & Dialogue

Nomad AI Studio introduces industry-first autonomous multi-AI collaboration, debate, and task handoff:

- **Header Trigger**: Click the glowing violet **"🤝 AI Round-Table"** button in the top bar to open the orchestration drawer.
- **3 Classical Collaboration Modes**:
  - 🔄 **Sequential Relay**: `Claude ➔ ChatGPT ➔ Gemini ➔ Grok` — as each AI finishes, the system extracts the key output and hands it off with a context-rich prompt template to the next model.
  - ⚔️ **Debate & Review**: One model proposes, and another model critiques, audits, and stress-tests for edge cases and vulnerabilities.
  - 👑 **Master & Workers**: A master coordinator AI breaks down complex goals into subtasks and delegates them to specialized engines.
- **Automated Stream Detection & Safeguards**:
  - Dedicated DOM Response Extractors and Streaming Detectors wait for output stabilization before handoff.
  - Configurable round limits (1 ~ 5 rounds), turn delays, and one-click Pause/Stop controls prevent infinite loops.
  - Live status HUD and chronological conversation relay log.

### 7.6 1-Click Concurrent Prompt Dispatcher

- **Unified Global Input Bar**: Persistent composer at the bottom of the workstation.
- **Target Selection**: Check or uncheck target AI engines (Claude, ChatGPT, Gemini, Grok — all selected by default).
- **Simultaneous Submission**: Press `Enter` (or click **"Dispatch All 🚀"**) to populate the prompt into all selected AI inputs and automatically trigger submission (use `Shift + Enter` for newlines).

### 7.7 Dialogue Full-Text Search & 8-Tag Semantic Filtering

The workspace includes a high-performance historical conversation retrieval and multi-dimensional filtering engine:

- **🔍 Instant Fuzzy Full-Text Search**: Case-insensitive real-time matching across session titles, full message history, user prompts, and custom tags.
- **🏷️ 8 Engineering Semantic Tags**: Aligned with software engineering lifecycle tags (`Feature`, `Bugfix`, `Design`, `Refactor`, `Docs`, `PoC`, `Research`, `Release`) with one-click multi-filtering.
- **Live Match Counters**: Badge indicators update dynamically to show matching conversation counts for each query and tag.

### 7.8 Zero-Trust Security & Session Persistence

- **Local Isolated Storage**: All cookies and authentication credentials are saved locally in `~/Library/Application Support/Nomad AI Studio` (older builds used `nomad-desktop`).
- **Persistent Logins**: Log in once to each AI service; sessions persist across application restarts.
- **Direct Official Connection**: All traffic routes directly to official AI endpoints via TLS with zero proxy or intermediary telemetry servers.

### 7.9 Installation & Quick Launch

- **Official GitHub Releases Multi-Platform Packages**:
  - Visit the [GitHub Releases Latest Page](https://github.com/boboidvtw/nomad-ai-workspace/releases/latest) to download binaries for your OS:
    - 🍏 **macOS**: Download `Nomad-AI-Studio-1.4.0-arm64.dmg` and drag into Applications (or use the portable zip).
    - 🪟 **Windows**: Download `Nomad-AI-Studio-Setup-1.4.0.exe` and double-click to install.
    - 🐧 **Linux**: Download `Nomad-AI-Studio-1.4.0.AppImage` (chmod +x to run) or the `.deb` package.
- **Local Pre-installed App**: Available in `/Applications/Nomad AI Studio.app` and on your Desktop.
- **Command Line Launch**:
  ```bash
  npm run desktop
  ```
  For development with DevTools enabled, run `npm run desktop:dev`.

### 7.10 Bots: Persistent Identity, Canonical Chats & Multi-Bot Collaboration

A Bot is an Agent Roster member with an identity (`@handle`, name, avatar, persona) and one bound AI conversation. Design and API details: [SPEC-AGENT-BOTS](https://github.com/boboidvtw/nomad-ai-workspace/blob/main/SPEC-AGENT-BOTS.md) (Traditional Chinese).

**Where**: the Dashboard **🤖 Bots** tab (or open `http://127.0.0.1:8765/dashboard#bots`).

| Feature            | How                                                                  | Notes                                                                                                                                                                                                                                                      |
| :----------------- | :------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Edit identity      | Pick a Bot → change display name, avatar, sections, persona → Save   | The display name sets the `@handle` (`Research Buddy` → `@research-buddy`); duplicate handles are rejected                                                                                                                                                 |
| Canonical chat     | Nothing to set up                                                    | The first task opens a new conversation, sends the persona and binds it; later tasks return to it. A deleted conversation is rebound to a new one and logged on the timeline                                                                               |
| State light        | Right side of each row                                               | `idle / working / blocked / done / unknown`. Blocked means a usage limit, sign-out or rate limit; Studio shows a notice and the run resumes once you fix it (up to 15 minutes)                                                                             |
| Routines           | Add a schedule on the task board and assign it to the Bot            | Routines that drive an AI website start **disabled** and must be switched on (platform terms and cost); every run is logged on the Bot timeline                                                                                                            |
| @mention           | Type `@claude @research-buddy compare these options` in the composer | Sent to every mentioned Bot in parallel; unknown `@names` are left as they are and listed                                                                                                                                                                  |
| Group rooms        | Name the room, tick members, create, then post                       | Members reply in turn and see what the others said; messages sent meanwhile queue. `⏸ Stop` holds everyone, `@member` releases one, `@all` releases all; `🗑 Delete room` removes the room and its transcript (Stop it and wait while members are replying) |
| CLI agents (herdr) | Choose platform `herdr` when creating a Bot                          | Requires [herdr](https://github.com/herdrdev/herdr); name the herdr agent the same as the Bot's `@handle`                                                                                                                                                  |

**API examples** (token in `~/.nomad/daemon-token`):

```bash
curl -s -H "Authorization: Bearer $(cat ~/.nomad/daemon-token)" http://127.0.0.1:8765/api/bots
```

```bash
curl -s -X POST http://127.0.0.1:8765/api/bots/mentions -H "Authorization: Bearer $(cat ~/.nomad/daemon-token)" -H "Content-Type: application/json" -d '{"text":"@claude summarise today'"'"'s release notes"}'
```

**Storage & privacy**:

- `~/.nomad/roster.json` (Bot settings) and `~/.nomad/rooms.json` (room transcripts) are written by Studio only.
- Drive push adds `nomad-bots.json` with personas and settings only, **never** conversation URLs or runtime state.
- AI replies are treated as data: bot-to-bot messages have a hop limit (4) and a loop guard (20 per 5 minutes), and message text never triggers approvals or other actions.

**Turning Bots off**: set `bots.enabled` to `false` in the Studio settings file (`~/Library/Application Support/Nomad AI Studio/nomad-studio-settings.json` on macOS) and restart to get the pre-bots behaviour back (tasks still wait for the AI reply).

### 7.11 Laya Decision Engine

Laya takes a piece of text (the state) and the questions you define, and returns structured answers from one forward pass. It generates no text. Use it for classification, routing and yes/no decisions, not for writing or chat.

**The project has two unrelated things named Laya**:

|             | Laya service (Dashboard card) | Rule-based Laya (`packages/core`) |
| :---------- | :---------------------------- | :-------------------------------- |
| How         | Neural model                  | Keyword match over 6 rule sets    |
| Needs 8555  | Yes                           | No                                |
| Questions   | You define them               | 6 fixed intents                   |
| Entry point | Laya Lab, ⌘K routing, API     | Studio's pipeline test box        |

The rest of this section covers the Laya service.

**Start and stop** (the service does not start on its own):

```bash
~/.gemini/antigravity-ide/scratch/laya/start_service.sh
```

```bash
~/.gemini/antigravity-ide/scratch/laya/stop_service.sh
```

```bash
curl -s http://127.0.0.1:8555/health
```

It is ready when `loaded` lists three models. Startup takes about 10 seconds and the service holds about 1.4 GB of memory, so stop it when idle.

**From the Dashboard**:

1. Open the Dashboard and press 推論實驗室 on the Laya card (Laya 實驗室 in the header does the same).
2. Pick a preset and edit the state text. The preset sets the questions and options; the page cannot change them.
3. Press 發送推論請求. The first call takes about 2 seconds, later calls about 15 ms.
4. Read the result using the table below.

**Custom questions through the API**:

```bash
curl -s http://127.0.0.1:8555/v1/systemone -H 'content-type: application/json' -d '{"state":"My card was charged 3,500 without my approval. Please block it now.","questions":{"category":{"type":"choice","instructions":"Which kind of complaint is this?","criteria":{"fraud":"Fraud or a disputed charge","billing":"Billing question"}},"block":{"type":"noul","instructions":"Should the card be blocked now?","criteria":{"true":"Yes","false":"No"}}}}'
```

| Type     | Use          | Read this field                                         |
| :------- | :----------- | :------------------------------------------------------ |
| `choice` | Pick one     | `choice` is the answer; `probabilities` per option      |
| `noul`   | Yes or no    | `noul`; closer to 1 means yes                           |
| `score`  | Rate a level | `score` counts from 0; `legend` maps levels to meanings |

`answer_confidence` is the probability of the top option. Before acting automatically on it, check the threshold against your own data. `score` is sensitive to option wording, so specific descriptions give steadier results.

**Troubleshooting**:

| Symptom                             | Cause                                        | Fix                                                                                    |
| :---------------------------------- | :------------------------------------------- | :------------------------------------------------------------------------------------- |
| Card shows OFFLINE, `/health` works | Dashboard origin is not in the CORS list     | Make sure `allow_origins` in `laya/serve.py` has `http://127.0.0.1:8765`, then restart |
| Dashboard is not on 8765            | It moves to 8766 or later when 8765 is taken | Add that origin to `allow_origins`, then restart                                       |
| `/health` does not answer           | Service is down or failed to start           | Run `start_service.sh`, then read `laya_serve.log` next to it                          |
| Accuracy drops past 20 options      | Options share a fixed token budget           | Split into two questions, or use Jev                                                   |

**Compared with TypeSafe Jev**: Laya speaks Jev's `POST /v1/systemone` protocol, so an existing Jev client only needs a new `baseUrl`. Laya is self-hosted with open weights, keeps data on your machine and has no API fee. Jev is a closed cloud service that needs no local compute and scores higher with many options.

### 7.12 Dashboard One-Click Start & Stop

Every card has ▶ 啟動 (start), ■ 關閉 (stop) and 📖 操作說明 (how-to). Status comes from real local checks. After a press the card shows 啟動中…, then 執行中 or the reason it failed.

| Card                    | Start                                    | Stop                  | Notes                                               |
| :---------------------- | :--------------------------------------- | :-------------------- | :-------------------------------------------------- |
| Laya                    | Starts port 8555                         | Stops the service     |                                                     |
| LM Studio               | Opens the API on 1234                    | Stops only the API    | Load a model separately                             |
| Hermes Agent (terminal) | Opens a terminal window running `hermes` | Not offered           | Type `/exit` in the window to end it                |
| Hermes Web              | Starts the UI on 9119 and opens it       | Stops it              | First run builds the UI; opens it once started      |
| Hermes Telegram gateway | Connects to Telegram                     | Disconnects           | It starts answering messages, so it asks first      |
| MAIH                    | Builds and starts all containers         | `docker compose down` | First run takes minutes; volumes are kept           |
| PostgreSQL              | Starts the database                      | `docker compose down` | Also stops Adminer; data is kept                    |
| Redis                   | Starts Redis                             | `docker compose down` | Data is kept                                        |
| Adminer                 | Starts with PostgreSQL                   | Stops only Adminer    |                                                     |
| Obsidian                | Opens the app                            | Quits the app         |                                                     |
| Nomad AI Studio         | Opens the app                            | Quits the app         | Closes the Dashboard too, so it asks first          |
| Claude Code, Codex      | Opens a new terminal window              | Not offered           | End them in the terminal, so other sessions survive |
| Nomad orchestrator      | Unavailable                              | Unavailable           | Its install path no longer exists                   |

A service with a web UI (Hermes Web for now) opens it in the system browser once a ▶ 啟動 start completes; while it is already running, press 🌐 開啟介面 (open UI).

Docker services open OrbStack first. When OrbStack starts, other containers set to restart automatically (such as cumora) come up too. Stopping a service does not stop OrbStack, so quit it yourself when idle.

**Safety**:

- Buttons send a service id only. Commands live in `packages/core/src/services/service-registry.js`; nothing in a request becomes a command.
- The API needs `~/.nomad/daemon-token` and checks Host and Origin.
- Nothing runs through a shell, and no action passes data-deleting flags.
- Before stopping a process, its command line is checked. A mismatch is refused, so other programs are not closed by mistake.

**Logs**: `~/.nomad/service-logs/<service-id>.log`. Check here first when a button reports a failure.

**API** (token in `~/.nomad/daemon-token`):

```bash
curl -s -H "Authorization: Bearer $(cat ~/.nomad/daemon-token)" http://127.0.0.1:8765/api/services
```

```bash
curl -s -X POST -H "Authorization: Bearer $(cat ~/.nomad/daemon-token)" http://127.0.0.1:8765/api/services/adminer/start
```

---

### 7.13 Schedule Calendar

The Dashboard's "📅 排程行事曆" tab shows recurring schedules on a month grid, split into days in your computer's time zone:

| Chip              | Meaning                                | Source                                                                                                |
| :---------------- | :------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| 預計 ×N (planned) | the schedule will run N times that day | projected from its next run time and its interval or cron expression; disabled schedules are left out |
| 已跑 ×N (ran)     | the schedule created N tasks that day  | tasks' `metadata.triggeredByScheduleId`; red when any failed                                          |
| 回讀 (readback)   | a shipping readback is due             | see 7.14                                                                                              |
| 目標 (target)     | a shipping target date                 | see 7.14                                                                                              |

Days follow the browser's IANA time zone, so DST changes land on the right day. Click a day for details: first run time, assignee, and task counts per status. Very dense schedules (for example every second) are projected for their first 100,000 runs only, and the page says so.

Besides a fixed interval, a schedule can run at set times with `cronExpr` (five fields: minute hour day-of-month month day-of-week, or `@hourly`, `@daily`, `@weekly`, `@monthly`, `@yearly`). When `cronExpr` is set, `intervalMs` is ignored. `timeZone` is an IANA zone such as `Asia/Taipei`; leave it out to use the time zone of the computer running the daemon. The calendar's "planned" chips use the same rules. A bad expression, an unknown zone, or a date that never happens (such as `0 0 31 2 *`) is refused with a 400 and a reason when you create the schedule. If Studio was closed through a scheduled time, it runs once when you reopen it and then waits for the next time; it does not replay every missed run.

```bash
curl -s -X POST -H "Authorization: Bearer $(cat ~/.nomad/daemon-token)" -H "Content-Type: application/json" \
  -d '{"name":"Morning digest","cronExpr":"0 9 * * *","timeZone":"Asia/Taipei","taskTemplate":{"title":"Summarise today"}}' \
  http://127.0.0.1:8765/api/tasks/schedule
```

```bash
curl -s -H "Authorization: Bearer $(cat ~/.nomad/daemon-token)" \
  "http://127.0.0.1:8765/api/calendar?from=2026-11-01T00:00:00Z&to=2026-12-01T00:00:00Z&tz=-480"
```

`timeZone` is an optional IANA zone; `tz` is `Date#getTimezoneOffset()` (Taipei is -480, within ±1440) and is used only without `timeZone`. One request covers at most 62 days.

### 7.14 Shipping Lifecycle

The "🚢 交付" tab follows a feature from idea to a confirmed result after release, and every gate needs evidence. It borrows the workflow from [Cumora](https://github.com/yetone/cumora)'s SHIPPING.md (MIT):

`draft → contract → building → verifying → ready → releasing → watching → learned`, plus `paused` and `archived`.

| To enter  | It needs                                                                                   |
| :-------- | :----------------------------------------------------------------------------------------- |
| contract  | problem, desired outcome, contract                                                         |
| building  | at least one builder and one invariant                                                     |
| verifying | every required invariant covered by an evidence square; every required square has an owner |
| ready     | every required square passed, including passed user-path, trace and release-note squares   |
| releasing | release notes, rollback plan, measurable baseline, approver                                |
| watching  | a passed smoke check; the readback is due 24 hours later                                   |
| learned   | a passed readback and no failing regression for the feature                                |

**Rules**:

- A square needs evidence to pass or fail. A builder cannot pass their own square or approve their own release, and only the approver can record an approval.
- The builder list is fixed once building starts. A ready feature takes no new squares, and moving a square back from passed returns it to verifying. Every gate re-checks all earlier gates.
- A readback can pass only once it is due (24 hours after the smoke check); a failure can be recorded at any time.
- The caller states the actor and the machine has one token, so the separation rules guard against mistakes rather than enforce access.
- A failed square creates a friction item and a failing regression automatically; failing the same square again updates those instead of adding more.
- A failed smoke check or readback sends the feature back to building and reopens every square; a failed readback is critical friction.
- A readback not recorded by its due time is marked overdue with one medium friction item (checked every minute).
- A square can be linked to a task: approving that task in the Task Control Plane review gate passes the square, rejecting it fails the square, and the reviewer and feedback become the evidence.
- Every change is appended to an event log that is never edited. Data lives in `~/.nomad/shipping.json` (mode 0600). The daemon and the Studio share the file and reload it after the other one writes.

**Bots in a group room can report too**: set a square's owner to a bot's `@handle` (for example `@grok`) and the bot can run `SHIP:` lines in its room reply:

```text
SHIP: square <feature id> <square id> running|passed|failed --evidence "what you checked"
SHIP: friction <feature id|none> "<title>" --severity low|medium|high|critical
SHIP: regression <feature id> "<title>" --command "..." --expected "..."
SHIP: create "<title>" --problem "..." --outcome "..." --contract "..."
```

- The room decides the actor (the replying bot), so a bot cannot speak for someone else. A bot reports only on squares assigned to it, cannot change a square that has passed, and cannot pass a square it builds.
- `create` lists only the bot as a builder and refuses a title a live feature already has. `friction` and `regression` work only on live features the bot builds or owns a square of (`friction none` is always allowed).
- Moving a feature, releases, approvals, smoke checks and readbacks stay with you in the Shipping tab.
- The results of one reply are written back to the transcript as one "🚢 交付" entry, with the reason when refused, so the bot sees it next turn. Each member's prompt lists the squares assigned to it. At most 5 commands run per reply.

**API**: `/api/shipping` (list, create), `/api/shipping/<id>` (read, PATCH the contract), `/api/shipping/<id>/{advance,pause,resume,archive,invariants,squares,release,smoke,readback,regressions}`, `/api/shipping/<id>/squares/<square id>` (record a result), `.../link` (link a task), `/api/shipping/friction`, `/api/shipping/regressions/<id>`. A closed gate returns 409 with `details.missing`.

### 7.15 Local Model Operates Desktop Apps (Desktop Agent)

A local model on LM Studio reads a macOS app's accessibility tree, clicks and types through [agent-desktop](https://github.com/vercel-labs/agent-desktop) (Apache-2.0). The model and the screen content stay on this computer.

**Before you start**:

| Item                  | How                                                                                                                                                                                                                                                                                                                         |
| :-------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Install agent-desktop | `npm i -g agent-desktop`; Studio looks in PATH, `~/.local/bin`, `/opt/homebrew/bin` and `/usr/local/bin`, or set `NOMAD_AGENT_DESKTOP_BIN`                                                                                                                                                                                  |
| Accessibility access  | System Settings → Privacy & Security → Accessibility, add **Nomad AI Studio** (`agent-desktop permissions --guide` opens it). **The packaged app in `/Applications` needs its own grant**: a dev build started from a terminal inherits the terminal's access, so a working dev build does not mean the packaged app has it |
| Local model           | Load a model with tool calling in LM Studio and start the server (`lms server start`); `qwen3.8-27b-uncensored-mlx` is tested                                                                                                                                                                                               |

**Use**: sidebar "⚙️ 設定" tab → "🖥️ 本機模型操作桌面 App". Enter the app name (e.g. `Finder`), the model (blank = first model on the server), the step limit (default 8, max 20) and the task → "▶ 執行". Each tool call and result is listed as it happens, then the answer; "■ 中止" stops after the current step. The endpoint is the host and port of "本機推論端點" above, local addresses only.

The model has four tools only: `snapshot`, `click`, `type` and `done`. It cannot press shortcuts, open or quit apps, delete or save, so open the app and its window first. `WINDOW_NOT_FOUND`, `APP_NOT_FOUND` and `PERM_DENIED` end the run at once. When an app has several windows, type part of a title into the "window title" field to work in that window only; the run stays on it (blank = the focused or first visible window, also fixed for the whole run). If typing into a web field (Safari, Chromium) is reported as not matching, the agent first checks whether the text landed, then writes the value with `set-value` (works for single-line fields). Safari multi-line text areas need "Allow physical input", which takes focus and the cursor, so leave the computer alone while it runs. agent-desktop keeps snapshot records in `~/.agent-desktop/`; delete them when not needed.

## 8. 🔄 How to Reload After Updates

1. Open Chrome extension management page at `chrome://extensions/`.
2. Locate **Nomad AI Workspace** and click the **Reload (🔄)** icon in the bottom-right corner.
3. Refresh [grok.com](https://grok.com/), [claude.ai](https://claude.ai/), [chatgpt.com](https://chatgpt.com/), or [gemini.google.com](https://gemini.google.com/).
4. Enjoy a seamless, unified multi-AI workspace experience!
