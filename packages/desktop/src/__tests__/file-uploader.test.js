const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  validateFilePaths,
  uploadFilesToWebview,
  checkSensitivePath,
} = require('../file-uploader');

test('file-uploader: validateFilePaths rejects empty, non-array, missing, and directory paths', () => {
  assert.equal(validateFilePaths([]).ok, false);
  assert.equal(validateFilePaths(null).ok, false);
  assert.equal(validateFilePaths('not-an-array').ok, false);
  assert.equal(validateFilePaths(['']).ok, false);
  assert.equal(validateFilePaths(['   ']).ok, false);
  assert.equal(validateFilePaths([123]).ok, false);
  assert.equal(validateFilePaths(['/nonexistent/path/to/file.pdf']).ok, false);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nomad-upload-test-'));
  try {
    assert.equal(validateFilePaths([tmpDir]).ok, false);

    const sampleFile = path.join(tmpDir, 'report.pdf');
    fs.writeFileSync(sampleFile, '%PDF-1.4 fake');
    const res = validateFilePaths([sampleFile]);
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.deepEqual(res.files, [fs.realpathSync(sampleFile)]);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('file-uploader: blocks symlinks, sensitive files/dirs, and enforces count/size caps', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nomad-upload-sec-'));
  try {
    const targetFile = path.join(tmpDir, 'real.pdf');
    fs.writeFileSync(targetFile, '%PDF-1.4');
    const linkFile = path.join(tmpDir, 'link.pdf');
    fs.symlinkSync(targetFile, linkFile);

    const symRes = validateFilePaths([linkFile]);
    assert.equal(symRes.ok, false);
    if (!symRes.ok) assert.match(symRes.error, /Symbolic links/);

    const envFile = path.join(tmpDir, '.env.local');
    fs.writeFileSync(envFile, 'SECRET=1');
    const envRes = validateFilePaths([envFile]);
    assert.equal(envRes.ok, false);
    if (!envRes.ok) assert.match(envRes.error, /sensitive credential\/env/);

    const pemFile = path.join(tmpDir, 'server.pem');
    fs.writeFileSync(pemFile, 'KEY');
    assert.equal(validateFilePaths([pemFile]).ok, false);

    assert.match(
      checkSensitivePath(path.join(os.homedir(), '.ssh', 'id_rsa')) || '',
      /sensitive directory/,
    );
    assert.match(
      checkSensitivePath(path.join(os.homedir(), '.nomad', 'daemon-token')) || '',
      /sensitive directory/,
    );

    const tooMany = validateFilePaths([targetFile, targetFile, targetFile], { maxFiles: 2 });
    assert.equal(tooMany.ok, false);
    if (!tooMany.ok) assert.match(tooMany.error, /Too many files/);

    const tooBig = validateFilePaths([targetFile], { maxBytes: 2 });
    assert.equal(tooBig.ok, false);
    if (!tooBig.ok) assert.match(tooBig.error, /exceeds maximum size/);

    const outsideRoot = validateFilePaths([targetFile], { allowedRoots: ['/var/empty'] });
    assert.equal(outsideRoot.ok, false);
    if (!outsideRoot.ok) assert.match(outsideRoot.error, /outside allowed roots/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('file-uploader: uploadFilesToWebview attaches CDP, sets files, waits settleMs, and detaches', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nomad-upload-cdp-'));
  const imgPath = path.join(tmpDir, 'scan.png');
  fs.writeFileSync(imgPath, 'fake-png');

  try {
    let attached = false;
    /** @type {number[]} */
    const sleeps = [];
    /** @type {Array<{ method: string, params?: any }>} */
    const commands = [];

    const mockWc = {
      debugger: {
        isAttached: () => attached,
        attach: () => {
          attached = true;
        },
        detach: () => {
          attached = false;
        },
        sendCommand: async (/** @type {string} */ method, /** @type {any} */ params) => {
          commands.push({ method, params });
          if (method === 'DOM.getDocument') return { root: { nodeId: 1 } };
          if (method === 'DOM.querySelector') return { nodeId: 42 };
          return {};
        },
      },
      executeJavaScript: async () => ({ clicked: null }),
    };

    const res = await uploadFilesToWebview(mockWc, 'gemini', [imgPath], {
      settleMs: 1200,
      waitMs: 0,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    });

    assert.equal(res.ok, true);
    assert.equal(attached, false);
    assert.deepEqual(sleeps, [1200]);
    const setFilesCmd = commands.find((c) => c.method === 'DOM.setFileInputFiles');
    assert.ok(setFilesCmd);
    assert.equal(setFilesCmd.params.nodeId, 42);
    assert.deepEqual(setFilesCmd.params.files, [fs.realpathSync(imgPath)]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('file-uploader: clicks attach button if input[type=file] is lazily mounted', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nomad-upload-lazy-'));
  const pdfPath = path.join(tmpDir, 'contract.pdf');
  fs.writeFileSync(pdfPath, '%PDF-1.4');

  try {
    let attached = false;
    let queryCount = 0;
    let clickedReveal = false;

    const mockWc = {
      debugger: {
        isAttached: () => attached,
        attach: () => {
          attached = true;
        },
        detach: () => {
          attached = false;
        },
        sendCommand: async (/** @type {string} */ method) => {
          if (method === 'DOM.getDocument') return { root: { nodeId: 1 } };
          if (method === 'DOM.querySelector') {
            queryCount += 1;
            return { nodeId: queryCount >= 2 ? 99 : 0 };
          }
          return {};
        },
      },
      executeJavaScript: async () => {
        clickedReveal = true;
        return { clicked: 'button[aria-label*="Upload"]' };
      },
    };

    const res = await uploadFilesToWebview(mockWc, 'gemini', [pdfPath], {
      settleMs: 0,
      waitMs: 0,
      sleep: async () => {},
    });

    assert.equal(res.ok, true);
    assert.equal(clickedReveal, true);
    assert.equal(queryCount, 2);
    assert.equal(attached, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('file-uploader: preserves pre-attached debugger, detaches on CDP throw, and handles missing debugger', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nomad-upload-err-'));
  const txtPath = path.join(tmpDir, 'notes.txt');
  fs.writeFileSync(txtPath, 'hello');

  try {
    const noDbg = await uploadFilesToWebview(/** @type {any} */ ({}), 'gemini', [txtPath]);
    assert.equal(noDbg.ok, false);
    if (!noDbg.ok) assert.match(noDbg.error, /debugger unavailable/);

    let attached = true;
    const mockWc = {
      debugger: {
        isAttached: () => attached,
        attach: () => {
          throw new Error('should not re-attach');
        },
        detach: () => {
          attached = false;
        },
        sendCommand: async (/** @type {string} */ method) => {
          if (method === 'DOM.getDocument') return { root: { nodeId: 1 } };
          if (method === 'DOM.querySelector') return { nodeId: 0 };
          return {};
        },
      },
      executeJavaScript: async () => ({ clicked: null }),
    };

    const res = await uploadFilesToWebview(mockWc, 'claude', [txtPath], {
      settleMs: 0,
      waitMs: 0,
      sleep: async () => {},
    });

    assert.equal(res.ok, false);
    if (!res.ok) assert.match(res.error, /No <input type="file"> found/);
    assert.equal(attached, true);

    let throwAttached = false;
    const throwWc = {
      debugger: {
        isAttached: () => throwAttached,
        attach: () => {
          throwAttached = true;
        },
        detach: () => {
          throwAttached = false;
        },
        sendCommand: async () => {
          throw new Error('CDP disconnected');
        },
      },
    };
    const throwRes = await uploadFilesToWebview(throwWc, 'gemini', [txtPath], {
      settleMs: 0,
      waitMs: 0,
    });
    assert.equal(throwRes.ok, false);
    if (!throwRes.ok) assert.match(throwRes.error, /CDP disconnected/);
    assert.equal(throwAttached, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
