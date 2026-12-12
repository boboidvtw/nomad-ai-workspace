/**
 * Nomad AI Studio - Webview File Uploader
 * Attaches local files (PDFs, images, documents) to a platform webview's
 * `<input type="file">` via Chromium DevTools Protocol (DOM.setFileInputFiles),
 * avoiding base64 size limits and preserving native `isTrusted` browser events.
 * Uses internal webview `{ ok, files | error }` convention (matching openPlatformChat).
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const DEFAULT_SETTLE_MS = 1500;
const DEFAULT_INPUT_WAIT_MS = 15000;
const INPUT_POLL_INTERVAL_MS = 450;
const MAX_UPLOAD_FILES = 10;
const MAX_UPLOAD_FILE_BYTES = 100 * 1024 * 1024; // 100 MiB per file

/**
 * Sensitive directories and filenames blocked from being uploaded to external web AIs.
 */
const SENSITIVE_DIR_NAMES = new Set(['.ssh', '.aws', '.gnupg', '.nomad', '.kube', '.docker', '.gemini']);
const SENSITIVE_FILE_PATTERNS = [
  /^\.env(\..+)?$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i,
  /^(daemon-token|credentials(\.json)?)$/i,
  /\.(pem|key|p12|pfx|kdbx)$/i,
];

/**
 * Fallback selectors to reveal a lazily-mounted `<input type="file">` when not yet in the DOM.
 */
const ATTACH_BUTTON_SELECTORS = [
  'button[aria-label*="Upload" i]',
  'button[aria-label*="Add file" i]',
  'button[aria-label*="Attach" i]',
  'button[aria-label*="上傳"]',
  'button[aria-label*="新增檔案"]',
  'button[aria-label*="附件"]',
  'button[data-testid*="attach" i]',
  'button[data-testid*="upload" i]',
  'button.upload-card-button',
];

/**
 * Checks if a canonical file path falls inside a sensitive directory or matches a credential pattern.
 * @param {string} realPath
 * @returns {string | null} reason if blocked, null otherwise
 */
function checkSensitivePath(realPath) {
  const home = os.homedir();
  const relFromHome = path.relative(home, realPath);
  const inHome = relFromHome && !relFromHome.startsWith('..') && !path.isAbsolute(relFromHome);
  const segments = realPath.split(path.sep);

  if (inHome) {
    const firstHomeSeg = relFromHome.split(path.sep)[0];
    if (SENSITIVE_DIR_NAMES.has(firstHomeSeg)) {
      return `Access denied: uploading files from sensitive directory ~/${firstHomeSeg} is blocked`;
    }
  }
  for (const seg of segments) {
    if (SENSITIVE_DIR_NAMES.has(seg)) {
      return `Access denied: uploading files inside ${seg} is blocked`;
    }
  }

  const base = path.basename(realPath);
  for (const pattern of SENSITIVE_FILE_PATTERNS) {
    if (pattern.test(base)) {
      return `Access denied: uploading sensitive credential/env file "${base}" is blocked`;
    }
  }
  return null;
}

/**
 * Validates and resolves local file paths before passing them to CDP.
 * Enforces file count/size caps, rejects symlinks, and blocks sensitive credential paths.
 * @param {unknown} files
 * @param {{ maxFiles?: number, maxBytes?: number, allowedRoots?: string[] }} [options]
 * @returns {{ ok: true, files: string[] } | { ok: false, error: string }}
 */
function validateFilePaths(files, options = {}) {
  if (!Array.isArray(files) || files.length === 0) {
    return { ok: false, error: 'files must be a non-empty array of file paths' };
  }
  const maxFiles = options.maxFiles ?? MAX_UPLOAD_FILES;
  const maxBytes = options.maxBytes ?? MAX_UPLOAD_FILE_BYTES;
  if (files.length > maxFiles) {
    return { ok: false, error: `Too many files: maximum ${maxFiles} files allowed per request` };
  }

  /** @type {string[]} */
  const resolved = [];
  for (const raw of files) {
    if (typeof raw !== 'string' || !raw.trim()) {
      return { ok: false, error: 'Each file path must be a non-empty string' };
    }
    const abs = path.resolve(raw.trim());
    let lstat;
    try {
      lstat = fs.lstatSync(abs);
    } catch (e) {
      const code = /** @type {NodeJS.ErrnoException} */ (e).code;
      if (code === 'ENOENT') return { ok: false, error: `File not found: ${abs}` };
      return { ok: false, error: `Cannot inspect file ${abs}: ${e instanceof Error ? e.message : String(e)}` };
    }
    if (lstat.isSymbolicLink()) {
      return { ok: false, error: `Symbolic links are not allowed for upload: ${abs}` };
    }
    if (!lstat.isFile()) {
      return { ok: false, error: `Path is not a regular file: ${abs}` };
    }
    if (lstat.size > maxBytes) {
      return {
        ok: false,
        error: `File exceeds maximum size (${Math.round(maxBytes / (1024 * 1024))} MiB): ${path.basename(abs)}`,
      };
    }

    let realPath;
    try {
      realPath = fs.realpathSync(abs);
    } catch (e) {
      return { ok: false, error: `Cannot resolve file ${abs}: ${e instanceof Error ? e.message : String(e)}` };
    }

    const blockedReason = checkSensitivePath(realPath);
    if (blockedReason) {
      return { ok: false, error: blockedReason };
    }

    if (Array.isArray(options.allowedRoots) && options.allowedRoots.length > 0) {
      const withinAllowed = options.allowedRoots.some((root) => {
        const realRoot = fs.realpathSync(path.resolve(root));
        const rel = path.relative(realRoot, realPath);
        return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
      });
      if (!withinAllowed) {
        return { ok: false, error: `Access denied: ${realPath} is outside allowed roots` };
      }
    }

    resolved.push(realPath);
  }
  return { ok: true, files: resolved };
}

/**
 * Builds an in-page script that tries to click an upload/attach trigger button
 * so lazily-mounted `<input type="file">` elements appear in the DOM.
 * @returns {string}
 */
function buildRevealFileInputScript() {
  const selectorsJson = JSON.stringify(ATTACH_BUTTON_SELECTORS);
  return `(() => {
    const selectors = ${selectorsJson};
    for (const sel of selectors) {
      const btn = document.querySelector(sel);
      if (btn && typeof btn.click === 'function' && !btn.disabled) {
        btn.click();
        return { clicked: sel };
      }
    }
    return { clicked: null };
  })()`;
}

/**
 * Uploads one or more local files into a platform WebContents via CDP `DOM.setFileInputFiles`.
 * @param {{ debugger: any, executeJavaScript?: (code: string) => Promise<any> }} wc
 * @param {string} platform
 * @param {string[]} files
 * @param {{ settleMs?: number, waitMs?: number, pollMs?: number, sleep?: (ms: number) => Promise<void>, now?: () => number, validate?: typeof validateFilePaths }} [options]
 * @returns {Promise<{ ok: true, files: string[] } | { ok: false, error: string }>}
 */
async function uploadFilesToWebview(wc, platform, files, options = {}) {
  const validate = options.validate || validateFilePaths;
  const check = validate(files);
  if (!check.ok) return check;

  if (!wc || !wc.debugger) {
    return { ok: false, error: `Platform ${platform} webContents debugger unavailable` };
  }

  const sleep = options.sleep || ((/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms)));
  const now = options.now || Date.now;
  const settleMs = options.settleMs ?? DEFAULT_SETTLE_MS;
  const waitMs = options.waitMs ?? DEFAULT_INPUT_WAIT_MS;
  const pollMs = options.pollMs ?? INPUT_POLL_INTERVAL_MS;
  const dbg = wc.debugger;
  let didAttach = false;

  try {
    if (!dbg.isAttached()) {
      dbg.attach('1.3');
      didAttach = true;
    }
    await dbg.sendCommand('DOM.enable');

    const findInputNodeId = async () => {
      const doc = await dbg.sendCommand('DOM.getDocument', { depth: 1 });
      const rootId = doc?.root?.nodeId;
      if (!rootId) return 0;
      const q = await dbg.sendCommand('DOM.querySelector', {
        nodeId: rootId,
        selector: 'input[type="file"]',
      });
      return q?.nodeId || 0;
    };

    const deadline = now() + waitMs;
    let nodeId = await findInputNodeId();
    let triedReveal = false;

    while (!nodeId) {
      if (!triedReveal && typeof wc.executeJavaScript === 'function') {
        triedReveal = true;
        await wc.executeJavaScript(buildRevealFileInputScript()).catch(() => null);
        await sleep(pollMs);
        nodeId = await findInputNodeId();
        if (nodeId) break;
      }
      if (now() >= deadline) break;
      await sleep(pollMs);
      nodeId = await findInputNodeId();
    }

    if (!nodeId) {
      return {
        ok: false,
        error: `No <input type="file"> found on ${platform} page; make sure you are logged in to a chat`,
      };
    }

    await dbg.sendCommand('DOM.setFileInputFiles', {
      nodeId,
      files: check.files,
    });

    if (settleMs > 0) {
      await sleep(settleMs);
    }

    return { ok: true, files: check.files };
  } catch (e) {
    return {
      ok: false,
      error: `File upload failed on ${platform}: ${e instanceof Error ? e.message : String(e)}`,
    };
  } finally {
    if (didAttach) {
      try {
        if (dbg.isAttached()) dbg.detach();
      } catch {
        // ignore detach errors on destroyed webContents
      }
    }
  }
}

module.exports = {
  ATTACH_BUTTON_SELECTORS,
  MAX_UPLOAD_FILES,
  MAX_UPLOAD_FILE_BYTES,
  checkSensitivePath,
  validateFilePaths,
  buildRevealFileInputScript,
  uploadFilesToWebview,
};
