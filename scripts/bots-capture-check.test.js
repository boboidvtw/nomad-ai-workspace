import { mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  buildProbe,
  classifyResult,
  compareChats,
  isEntryPoint,
  MAX_UNCONFIRMED_MESSAGES,
  parseArgs,
  planRun,
  shouldStopBot,
  summarize,
} from './bots-capture-check.mjs';

describe('bots-capture-check', () => {
  it('builds a probe whose message carries its one-time code', () => {
    const probe = buildProbe('claude', 3, 'abc123');
    expect(probe.code).toBe('NC-claude-3-abc123');
    expect(probe.message).toContain(probe.code);
  });

  it('classifies captured, mismatched, blocked, timed-out and failed runs', () => {
    const code = 'NC-x-1-aaaaaa';
    expect(classifyResult({ success: true, data: { reply: `ok ${code}` } }, code)).toBe('captured');
    expect(classifyResult({ success: true, data: { reply: 'Delegated to webview' } }, code)).toBe(
      'mismatch',
    );
    const timeout = { success: false, errorCode: 'BOT_RESPONSE_TIMEOUT_005' };
    expect(classifyResult({ ...timeout, message: 'claude stayed blocked: usage' }, code)).toBe(
      'blocked',
    );
    expect(classifyResult({ ...timeout, message: 'did not finish replying' }, code)).toBe(
      'timeout',
    );
    expect(classifyResult({ success: false, errorCode: 'OTHER', message: 'x' }, code)).toBe(
      'error',
    );
  });

  it('summarizes capture rate against the target and collects chat URLs', () => {
    const records = [
      ...Array.from({ length: 9 }, () => ({
        bot: 'a',
        outcome: 'captured',
        chatUrl: 'u1',
      })),
      { bot: 'a', outcome: 'timeout', chatUrl: 'u1' },
      { bot: 'b', outcome: 'captured', chatUrl: 'u2' },
      { bot: 'b', outcome: 'mismatch', chatUrl: 'u3' },
    ];
    const s = summarize(records, 0.9);
    expect(s.a).toMatchObject({
      runs: 10,
      captured: 9,
      pass: true,
      chatUrls: ['u1'],
    });
    expect(s.a.outcomes).toEqual({ captured: 9, timeout: 1 });
    expect(s.b).toMatchObject({
      runs: 2,
      captured: 1,
      pass: false,
      chatUrls: ['u2', 'u3'],
    });
  });

  it('compares canonical chats with the previous report', () => {
    const previous = {
      a: { chatUrls: ['old', 'u1'] },
      b: { chatUrls: ['u2'] },
    };
    const current = {
      a: { chatUrls: ['u1'] },
      b: { chatUrls: ['u9'] },
      c: { chatUrls: ['u3'] },
    };
    expect(compareChats(previous, current)).toEqual({ a: true, b: false });
    expect(compareChats(null, current)).toEqual({});
  });

  it('parses options and rejects unknown flags', () => {
    expect(parseArgs(['--runs', '3', '--bots', 'claude,gemini'])).toMatchObject({
      runs: 3,
      bots: ['claude', 'gemini'],
      port: 8765,
      target: 0.9,
    });
    expect(() => parseArgs(['--nope', '1'])).toThrow('Unknown option --nope');
  });

  it('parses the flags that take no value', () => {
    expect(parseArgs(['--all', '--runs', '2', '--yes', '--keep-going'])).toMatchObject({
      all: true,
      runs: 2,
      yes: true,
      keepGoing: true,
    });
    expect(parseArgs(['--bots', 'grok'])).toMatchObject({
      all: false,
      yes: false,
      keepGoing: false,
    });
  });

  const roster = [
    { handle: 'claude', platform: 'claude' },
    { handle: 'grok', platform: 'grok' },
    { handle: 'chatgpt', platform: 'chatgpt' },
    { handle: 'local', platform: 'local-model' },
  ];

  it('will not probe every bot unless asked to', () => {
    const plan = planRun(parseArgs([]), roster);
    expect(plan.error).toMatch(/--bots/);
    expect(plan.bots).toEqual([]);

    const all = planRun(parseArgs(['--all', '--runs', '1']), roster);
    expect(all.error).toBeNull();
    expect(all.bots.map((b) => b.handle)).toEqual(['claude', 'grok', 'chatgpt']);
    expect(all.messages).toBe(3);
  });

  it('wants --yes before sending more than a few messages', () => {
    const big = planRun(parseArgs(['--bots', 'claude,grok']), roster);
    expect(big.messages).toBe(20);
    expect(big.messages).toBeGreaterThan(MAX_UNCONFIRMED_MESSAGES);
    expect(big.error).toMatch(/20 messages/);

    expect(planRun(parseArgs(['--bots', 'claude,grok', '--yes']), roster).error).toBeNull();
    expect(planRun(parseArgs(['--bots', 'grok', '--runs', '3']), roster)).toMatchObject({
      messages: 3,
      error: null,
    });
  });

  it('stops probing a bot after two failed runs in a row', () => {
    const opts = { keepGoing: false };
    expect(shouldStopBot([{ outcome: 'timeout' }], opts)).toBe(false);
    expect(shouldStopBot([{ outcome: 'captured' }, { outcome: 'timeout' }], opts)).toBe(false);
    expect(shouldStopBot([{ outcome: 'timeout' }, { outcome: 'blocked' }], opts)).toBe(true);
    expect(shouldStopBot([{ outcome: 'timeout' }, { outcome: 'error' }], { keepGoing: true })).toBe(
      false,
    );
  });

  it('detects the entry point through symlinked paths such as /tmp -> /private/tmp', () => {
    const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'nomad-entry-')));
    const real = path.join(dir, 'script.mjs');
    writeFileSync(real, '');
    const link = path.join(dir, 'link.mjs');
    symlinkSync(real, link);
    const metaUrl = pathToFileURL(real).href;
    expect(isEntryPoint(metaUrl, link)).toBe(true);
    expect(isEntryPoint(metaUrl, real)).toBe(true);
    expect(isEntryPoint(metaUrl, path.join(dir, 'other.mjs'))).toBe(false);
    expect(isEntryPoint(metaUrl, undefined)).toBe(false);
  });
});
