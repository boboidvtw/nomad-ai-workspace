#!/usr/bin/env node
/**
 * Nomad AI Studio - Lightweight Stdio MCP Bridge
 * Exposes Nomad AI Studio's web LLMs (Gemini, Claude, ChatGPT, Grok, Copilot, Perplexity)
 * and multi-AI roundtable orchestration to Antigravity / Claude Code / Cursor via MCP.
 * Zero external dependencies: communicates with LocalSyncBridge (127.0.0.1:8765) over HTTP.
 */

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const readline = require('readline');

const DEFAULT_PORT = 8765;
const DEFAULT_ASK_TIMEOUT_MS = 240_000;
const DEFAULT_ROUNDTABLE_TIMEOUT_MS = 300_000;
const POLL_INTERVAL_MS = 2000;
const PROTOCOL_VERSION = '2024-11-05';
const SERVER_INFO = { name: 'nomad-ai-studio', version: '1.4.0' };

const SUPPORTED_PLATFORMS = ['gemini', 'claude', 'chatgpt', 'grok', 'copilot', 'perplexity', 'local'];

const TOOLS = [
  {
    name: 'nomad_ask',
    description:
      'Delegate a task, prompt, or large file (PDF / image OCR / document) to a logged-in web AI inside Nomad AI Studio and return its full response to the main Agent.',
    inputSchema: {
      type: 'object',
      properties: {
        platform: {
          type: 'string',
          enum: SUPPORTED_PLATFORMS,
          default: 'gemini',
          description: 'Target AI platform in Nomad AI Studio (default: gemini).',
        },
        prompt: {
          type: 'string',
          description: 'The instruction or question to send to the AI.',
        },
        files: {
          type: 'array',
          items: { type: 'string' },
          description:
            'Optional absolute local file paths (e.g. PDFs, PNG/JPG images, docs) to upload into the web AI chat before sending the prompt.',
        },
        newChat: {
          type: 'boolean',
          default: false,
          description: 'Start a fresh conversation on the target platform before asking.',
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'nomad_roundtable',
    description:
      'Run a multi-AI collaboration session (relay, debate, or lead) across multiple web AIs in Nomad AI Studio and return the combined transcript.',
    inputSchema: {
      type: 'object',
      properties: {
        mode: {
          type: 'string',
          enum: ['relay', 'debate', 'lead'],
          default: 'relay',
          description: 'Collaboration mode: relay (sequential handoff), debate, or lead.',
        },
        participants: {
          type: 'array',
          items: { type: 'string', enum: ['claude', 'chatgpt', 'gemini', 'grok', 'copilot', 'perplexity'] },
          default: ['claude', 'chatgpt', 'gemini'],
          description: 'Ordered list of web AI platforms participating in the roundtable.',
        },
        topic: {
          type: 'string',
          description: 'Task or topic for the multi-AI roundtable.',
        },
        rounds: {
          type: 'number',
          default: 1,
          description: 'Number of collaboration rounds (default: 1).',
        },
        wait: {
          type: 'boolean',
          default: true,
          description: 'Wait until the roundtable completes and return the full transcript.',
        },
      },
      required: ['topic'],
    },
  },
  {
    name: 'nomad_orchestration_status',
    description: 'Check the current status and transcript of an ongoing or recent Nomad AI Studio roundtable.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'nomad_studio_status',
    description: 'Check if Nomad AI Studio is running, its active AI platforms, and layout state.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
];

/**
 * Resolves the Nomad Bridge auth token from env or ~/.nomad/daemon-token.
 * @param {string} [explicitToken]
 * @returns {string}
 */
function resolveBridgeToken(explicitToken) {
  if (explicitToken && explicitToken.trim()) return explicitToken.trim();
  if (process.env.NOMAD_BRIDGE_TOKEN && process.env.NOMAD_BRIDGE_TOKEN.trim()) {
    return process.env.NOMAD_BRIDGE_TOKEN.trim();
  }
  const tokenPath = path.join(os.homedir(), '.nomad', 'daemon-token');
  try {
    if (fs.existsSync(tokenPath)) {
      return fs.readFileSync(tokenPath, 'utf8').trim();
    }
  } catch {
    // ignore unreadable token file; bridge request will report 401 cleanly
  }
  return '';
}

/**
 * Performs an HTTP JSON request against Nomad LocalSyncBridge.
 * @param {string} baseUrl
 * @param {string} token
 * @param {'GET'|'POST'} method
 * @param {string} pathname
 * @param {unknown} [body]
 * @param {number} [timeoutMs]
 * @returns {Promise<{ status: number, json: any }>}
 */
function requestBridge(baseUrl, token, method, pathname, body, timeoutMs = 30_000) {
  return new Promise((resolve, reject) => {
    const url = new URL(pathname, baseUrl);
    const payload = body !== undefined ? JSON.stringify(body) : null;
    /** @type {Record<string, string>} */
    const headers = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (payload !== null) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = String(Buffer.byteLength(payload));
    }

    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port || DEFAULT_PORT,
        path: url.pathname + url.search,
        method,
        headers,
        timeout: timeoutMs,
      },
      (res) => {
        /** @type {Buffer[]} */
        const chunks = [];
        res.on('error', reject);
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let parsed = null;
          try {
            parsed = raw ? JSON.parse(raw) : {};
          } catch {
            parsed = { raw };
          }
          resolve({ status: res.statusCode || 0, json: parsed });
        });
      },
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Bridge request timed out after ${timeoutMs}ms (${method} ${pathname})`));
    });
    req.on('error', (err) => {
      if (/** @type {any} */ (err).code === 'ECONNREFUSED') {
        reject(
          new Error(
            `Cannot connect to Nomad AI Studio at ${baseUrl}. Please launch Nomad AI Studio.app first.`,
          ),
        );
        return;
      }
      reject(err);
    });

    if (payload !== null) req.write(payload);
    req.end();
  });
}

/**
 * Formats an MCP tool text response.
 * @param {string} text
 * @param {boolean} [isError=false]
 */
function toolText(text, isError = false) {
  return {
    content: [{ type: 'text', text }],
    ...(isError ? { isError: true } : {}),
  };
}

/**
 * Formats roundtable transcript entries into readable markdown.
 * @param {any} statusData
 */
function formatRoundtableTranscript(statusData) {
  const history = Array.isArray(statusData?.history) ? statusData.history : [];
  if (history.length === 0) {
    return JSON.stringify(statusData, null, 2);
  }
  const lines = [
    `Mode: ${statusData.mode || 'relay'} | State: ${statusData.state || 'unknown'} | Topic: ${statusData.topic || ''}`,
    '',
  ];
  for (const turn of history) {
    lines.push(`### [${turn.speaker || 'ai'}] (Round ${turn.round ?? '?'})`);
    lines.push(turn.content || turn.text || '');
    lines.push('');
  }
  return lines.join('\n').trim();
}

/**
 * Creates a testable MCP bridge request handler.
 * @param {{ baseUrl?: string, token?: string, request?: typeof requestBridge, sleep?: (ms: number) => Promise<void> }} [options]
 */
function createMcpBridgeHandler(options = {}) {
  const baseUrl =
    options.baseUrl ||
    process.env.NOMAD_BRIDGE_URL ||
    `http://127.0.0.1:${process.env.NOMAD_BRIDGE_PORT || DEFAULT_PORT}`;
  const getToken = () => resolveBridgeToken(options.token);
  const reqFn = options.request || requestBridge;
  const sleep = options.sleep || ((/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms)));

  /**
   * @param {string} name
   * @param {Record<string, any>} args
   */
  async function callTool(name, args = {}) {
    const token = getToken();

    if (name === 'nomad_studio_status') {
      const { status, json } = await reqFn(baseUrl, token, 'GET', '/api/status', undefined, 10_000);
      if (status >= 400 || !json?.success) {
        return toolText(json?.message || `Bridge returned HTTP ${status}`, true);
      }
      return toolText(JSON.stringify(json.data || json, null, 2));
    }

    if (name === 'nomad_orchestration_status') {
      const { status, json } = await reqFn(
        baseUrl,
        token,
        'GET',
        '/api/orchestration/status',
        undefined,
        10_000,
      );
      if (status >= 400 || !json?.success) {
        return toolText(json?.message || `Bridge returned HTTP ${status}`, true);
      }
      return toolText(formatRoundtableTranscript(json.data));
    }

    if (name === 'nomad_ask') {
      const prompt = typeof args.prompt === 'string' ? args.prompt.trim() : '';
      if (!prompt) {
        return toolText('Parameter "prompt" is required and must be a non-empty string.', true);
      }
      const platform =
        typeof args.platform === 'string' && args.platform.trim()
          ? args.platform.trim().toLowerCase()
          : 'gemini';
      if (args.files !== undefined && !Array.isArray(args.files)) {
        return toolText('Parameter "files" must be an array of local file paths.', true);
      }
      const files = Array.isArray(args.files) ? args.files : [];
      const newChat = Boolean(args.newChat);

      const { status, json } = await reqFn(
        baseUrl,
        token,
        'POST',
        '/api/ask',
        { platform, prompt, files, newChat },
        DEFAULT_ASK_TIMEOUT_MS,
      );
      if (status >= 400 || !json?.success) {
        return toolText(
          `[${platform}] ${json?.message || `Bridge returned HTTP ${status}`}`,
          true,
        );
      }
      const replyText = json.data?.text || '';
      const uploaded = Array.isArray(json.data?.filesUploaded) ? json.data.filesUploaded : [];
      const header =
        uploaded.length > 0
          ? `[${platform}] (uploaded ${uploaded.length} file(s): ${uploaded.map((/** @type {string} */ f) => path.basename(f)).join(', ')})\n\n`
          : `[${platform}]\n\n`;
      return toolText(header + replyText);
    }

    if (name === 'nomad_roundtable') {
      const topic = typeof args.topic === 'string' ? args.topic.trim() : '';
      if (!topic) {
        return toolText('Parameter "topic" is required and must be a non-empty string.', true);
      }
      const mode = args.mode || 'relay';
      const participants =
        Array.isArray(args.participants) && args.participants.length > 0
          ? args.participants
          : ['claude', 'chatgpt', 'gemini'];
      const rounds = typeof args.rounds === 'number' && args.rounds > 0 ? args.rounds : 1;
      const wait = args.wait !== false;

      const startRes = await reqFn(
        baseUrl,
        token,
        'POST',
        '/api/orchestration/start',
        { mode, participants, topic, maxRounds: rounds },
        15_000,
      );
      if (startRes.status >= 400 || !startRes.json?.success) {
        return toolText(
          startRes.json?.message || `Failed to start roundtable (HTTP ${startRes.status})`,
          true,
        );
      }
      if (!wait) {
        return toolText(`Roundtable started (${mode}: ${participants.join(' -> ')}).`);
      }

      const deadline = Date.now() + DEFAULT_ROUNDTABLE_TIMEOUT_MS;
      let consecutiveErrors = 0;
      while (Date.now() < deadline) {
        await sleep(POLL_INTERVAL_MS);
        let poll;
        try {
          poll = await reqFn(
            baseUrl,
            token,
            'GET',
            '/api/orchestration/status',
            undefined,
            10_000,
          );
          consecutiveErrors = 0;
        } catch (err) {
          consecutiveErrors += 1;
          if (consecutiveErrors >= 3) {
            return toolText(
              `Roundtable status polling failed: ${err instanceof Error ? err.message : String(err)}`,
              true,
            );
          }
          continue;
        }
        if (poll.status === 401 || poll.status === 403 || poll.status >= 500 || !poll.json?.success) {
          return toolText(
            poll.json?.message || `Roundtable status check failed (HTTP ${poll.status})`,
            true,
          );
        }
        const state = poll.json?.data?.state;
        if (state === 'completed' || state === 'idle' || state === 'stopped' || state === 'error') {
          return toolText(formatRoundtableTranscript(poll.json?.data), state === 'error');
        }
      }
      return toolText('Roundtable timed out waiting for completion; check nomad_orchestration_status.', true);
    }

    return toolText(`Unknown tool: ${name}`, true);
  }

  /**
   * Handles a single JSON-RPC 2.0 request object.
   * @param {any} msg
   * @returns {Promise<any | null>}
   */
  async function handleMessage(msg) {
    if (!msg || typeof msg !== 'object') return null;
    const { id, method, params } = msg;

    // Notifications have no id and expect no response.
    if (method === 'notifications/initialized' || id === undefined) {
      return null;
    }

    try {
      if (method === 'initialize') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: SERVER_INFO,
          },
        };
      }
      if (method === 'ping') {
        return { jsonrpc: '2.0', id, result: {} };
      }
      if (method === 'tools/list') {
        return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
      }
      if (method === 'tools/call') {
        const result = await callTool(params?.name, params?.arguments || {});
        return { jsonrpc: '2.0', id, result };
      }
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      };
    } catch (err) {
      if (method === 'tools/call') {
        return {
          jsonrpc: '2.0',
          id,
          result: toolText(err instanceof Error ? err.message : String(err), true),
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: err instanceof Error ? err.message : String(err) },
      };
    }
  }

  return { handleMessage, callTool };
}

function startStdioServer() {
  const { handleMessage } = createMcpBridgeHandler();
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) +
          '\n',
      );
      return;
    }
    const response = await handleMessage(msg);
    if (response !== null) {
      process.stdout.write(JSON.stringify(response) + '\n');
    }
  });
}

if (require.main === module) {
  startStdioServer();
}

module.exports = {
  TOOLS,
  resolveBridgeToken,
  formatRoundtableTranscript,
  createMcpBridgeHandler,
};
