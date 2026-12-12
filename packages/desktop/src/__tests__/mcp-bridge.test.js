const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { LocalSyncBridge } = require('../bridge');
const { createMcpBridgeHandler, resolveBridgeToken } = require('../mcp-bridge');

test('MCP Bridge: initialize, tools/list, and nomad_ask over real LocalSyncBridge', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nomad-mcp-test-'));
  const pdfPath = path.join(tmpDir, 'invoice.pdf');
  fs.writeFileSync(pdfPath, '%PDF-1.4 invoice');

  const authToken = 'test-mcp-bridge-token';
  /** @type {any} */
  let capturedAsk = null;
  let orchPollCount = 0;

  const bridge = new LocalSyncBridge({
    port: 19891,
    authToken,
    tasksPath: path.join(tmpDir, 'tasks.json'),
    onAskWebview: async (req) => {
      capturedAsk = req;
      return {
        success: true,
        data: { text: `Extracted text from ${path.basename(req.files?.[0] || '')}: Total $420.` },
      };
    },
    orchestrator: /** @type {any} */ ({
      start: async () => ({ success: true, mode: 'relay' }),
      getStatus: () => {
        orchPollCount += 1;
        return {
          mode: 'relay',
          state: orchPollCount >= 2 ? 'completed' : 'running',
          topic: 'Review architecture',
          history:
            orchPollCount >= 2
              ? [{ speaker: 'claude', round: 1, content: 'Looks solid.' }]
              : [],
        };
      },
    }),
  });

  await bridge.start();
  const mcp = createMcpBridgeHandler({
    baseUrl: `http://127.0.0.1:${bridge.port}`,
    token: authToken,
    sleep: async () => {},
  });

  try {
    // 1. initialize, ping, notification, unknown method
    const initRes = await mcp.handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    assert.equal(initRes.result.serverInfo.name, 'nomad-ai-studio');
    const pingRes = await mcp.handleMessage({ jsonrpc: '2.0', id: 11, method: 'ping' });
    assert.deepEqual(pingRes.result, {});
    assert.equal(await mcp.handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
    assert.equal(await mcp.handleMessage(null), null);
    const unknownMethod = await mcp.handleMessage({ jsonrpc: '2.0', id: 12, method: 'foo/bar' });
    assert.equal(unknownMethod.error.code, -32601);

    // 2. tools/list
    const listRes = await mcp.handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const toolNames = listRes.result.tools.map((/** @type {any} */ t) => t.name);
    assert.ok(toolNames.includes('nomad_ask'));
    assert.ok(toolNames.includes('nomad_roundtable'));
    assert.ok(toolNames.includes('nomad_orchestration_status'));
    assert.ok(toolNames.includes('nomad_studio_status'));

    // 3. nomad_ask with PDF file & newChat
    const askRes = await mcp.handleMessage({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'nomad_ask',
        arguments: {
          platform: 'gemini',
          prompt: 'OCR this PDF invoice and return the total.',
          files: [pdfPath],
          newChat: true,
        },
      },
    });
    assert.equal(askRes.result.isError, undefined);
    assert.equal(capturedAsk.platform, 'gemini');
    assert.equal(capturedAsk.newChat, true);
    assert.deepEqual(capturedAsk.files, [pdfPath]);
    assert.match(askRes.result.content[0].text, /uploaded 1 file\(s\): invoice\.pdf/);
    assert.match(askRes.result.content[0].text, /Total \$420/);

    // 3b. nomad_ask validation errors
    const badFiles = await mcp.handleMessage({
      jsonrpc: '2.0',
      id: 31,
      method: 'tools/call',
      params: { name: 'nomad_ask', arguments: { prompt: 'hi', files: 'not-array' } },
    });
    assert.equal(badFiles.result.isError, true);
    assert.match(badFiles.result.content[0].text, /must be an array/);

    const emptyFileEntry = await mcp.handleMessage({
      jsonrpc: '2.0',
      id: 32,
      method: 'tools/call',
      params: { name: 'nomad_ask', arguments: { prompt: 'hi', files: [''] } },
    });
    assert.equal(emptyFileEntry.result.isError, true);

    // 4. nomad_roundtable (wait: true & wait: false) & orchestration_status
    const rtRes = await mcp.handleMessage({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'nomad_roundtable',
        arguments: {
          mode: 'relay',
          participants: ['claude', 'gemini'],
          topic: 'Review architecture',
          wait: true,
        },
      },
    });
    assert.equal(rtRes.result.isError, undefined);
    assert.match(rtRes.result.content[0].text, /\[claude\] \(Round 1\)/);
    assert.match(rtRes.result.content[0].text, /Looks solid\./);

    const rtNowait = await mcp.handleMessage({
      jsonrpc: '2.0',
      id: 41,
      method: 'tools/call',
      params: {
        name: 'nomad_roundtable',
        arguments: { topic: 'Async topic', wait: false },
      },
    });
    assert.equal(rtNowait.result.isError, undefined);
    assert.match(rtNowait.result.content[0].text, /Roundtable started/);

    const orchStatus = await mcp.handleMessage({
      jsonrpc: '2.0',
      id: 42,
      method: 'tools/call',
      params: { name: 'nomad_orchestration_status', arguments: {} },
    });
    assert.equal(orchStatus.result.isError, undefined);

    // 5. nomad_studio_status & unknown tool
    const statusRes = await mcp.handleMessage({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'nomad_studio_status', arguments: {} },
    });
    assert.equal(statusRes.result.isError, undefined);
    assert.match(statusRes.result.content[0].text, /"status": "ready"/);

    const unknownTool = await mcp.handleMessage({
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: { name: 'nonexistent_tool', arguments: {} },
    });
    assert.equal(unknownTool.result.isError, true);
  } finally {
    await bridge.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('MCP Bridge: roundtable fails fast on 401 and tolerates transient poll errors', async () => {
  let calls = 0;
  const mcpTransient = createMcpBridgeHandler({
    baseUrl: 'http://127.0.0.1:8765',
    token: 'tok',
    sleep: async () => {},
    request: async (_base, _tok, method, pathname) => {
      calls += 1;
      if (method === 'POST' && pathname === '/api/orchestration/start') {
        return { status: 200, json: { success: true } };
      }
      if (calls === 2) throw new Error('transient socket reset');
      return {
        status: 200,
        json: { success: true, data: { state: 'completed', history: [{ speaker: 'gemini', round: 1, content: 'Done' }] } },
      };
    },
  });
  const okRes = await mcpTransient.handleMessage({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'nomad_roundtable', arguments: { topic: 'Test', wait: true } },
  });
  assert.equal(okRes.result.isError, undefined);
  assert.match(okRes.result.content[0].text, /Done/);

  const mcpAuthErr = createMcpBridgeHandler({
    baseUrl: 'http://127.0.0.1:8765',
    token: 'bad',
    sleep: async () => {},
    request: async (_base, _tok, method) =>
      method === 'POST'
        ? { status: 200, json: { success: true } }
        : { status: 401, json: { success: false, message: 'Unauthorized' } },
  });
  const errRes = await mcpAuthErr.handleMessage({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: { name: 'nomad_roundtable', arguments: { topic: 'Test', wait: true } },
  });
  assert.equal(errRes.result.isError, true);
  assert.match(errRes.result.content[0].text, /Unauthorized/);
});

test('MCP Bridge: reports clear error when Nomad AI Studio is not running and resolves token', async () => {
  assert.equal(resolveBridgeToken('explicit-tok'), 'explicit-tok');
  const prevEnv = process.env.NOMAD_BRIDGE_TOKEN;
  process.env.NOMAD_BRIDGE_TOKEN = 'env-tok';
  try {
    assert.equal(resolveBridgeToken(), 'env-tok');
  } finally {
    if (prevEnv === undefined) delete process.env.NOMAD_BRIDGE_TOKEN;
    else process.env.NOMAD_BRIDGE_TOKEN = prevEnv;
  }

  const mcp = createMcpBridgeHandler({
    baseUrl: 'http://127.0.0.1:19999',
    token: 'unused',
  });
  const res = await mcp.handleMessage({
    jsonrpc: '2.0',
    id: 10,
    method: 'tools/call',
    params: { name: 'nomad_ask', arguments: { prompt: 'hello' } },
  });
  assert.equal(res.result.isError, true);
  assert.match(res.result.content[0].text, /Cannot connect to Nomad AI Studio/);
});
