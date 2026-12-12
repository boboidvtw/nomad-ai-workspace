/**
 * Nomad AI Studio - Webview Task Runner
 * Runs one task prompt against a platform webview and waits for the settled reply,
 * so TaskRunner gets the AI's actual answer instead of a fire-and-forget receipt.
 *
 * When the task targets a bot (SPEC-AGENT-BOTS M2) the run happens inside the bot's
 * canonical chat: the first run opens a new conversation, sends the persona and binds the
 * resulting URL; later runs reopen that conversation. A conversation that no longer opens
 * is rebound to a fresh one and logged on the bot's timeline.
 * Governed by AGENTS.md Atomic Contract & Result Pattern.
 */

const {
  ok,
  err,
  ErrorCodes,
  BOT_STATE,
  isConversationUrl,
  isSameConversation,
} = require('@nomad/core');
const { dispatchUntilComposerReady } = require('./injectors');

const DEFAULT_BLOCKED_POLL_MS = 5000;
const DEFAULT_MAX_BLOCKED_MS = 15 * 60 * 1000;
const DEFAULT_COMPOSER_WAIT_MS = 20_000;
const DEFAULT_COMPOSER_RETRY_MS = 1500;

/**
 * @typedef {import('./orchestrator').ReplySnapshot} ReplySnapshot
 *
 * @typedef {Object} WebviewTaskRunnerDeps
 * @property {(platform: string, text: string) => Promise<Record<string, any>>} inject
 *   Same shape as main.js dispatchPromptToTargets: `{ [platform]: { ok, error? } }`.
 * @property {(platform: string, options: { previous: ReplySnapshot }) => Promise<{ settled: boolean, text: string, blocked?: boolean, reason?: string, dropped?: boolean }>} awaitSettled
 *   `previous` is the page read before the send; the wait must not return its reply as the answer.
 *   `dropped` means the page never showed the prompt, so it can be sent again.
 * @property {(platform: string) => Promise<ReplySnapshot>} [readReply] - the latest reply on the page and the page's reply count
 * @property {import('@nomad/core').BotRoster} [roster]
 * @property {(platform: string, url: string | null) => Promise<{ ok: boolean, error?: string }>} [openChat]
 *   Loads `url`, or a new conversation when null, and resolves once the page is ready.
 * @property {(platform: string) => Promise<string | null>} [currentUrl]
 * @property {(platform: string, files: string[]) => Promise<{ ok: boolean, error?: string }>} [uploadFiles]
 *   Attaches local files into the platform webview before injecting the prompt.
 * @property {(platform: string) => Promise<{ blocked: boolean, reason?: string }>} [checkBlocked]
 *   Looks at the page when a send fails: a signed-out or rate-limited page has no input box, and
 *   that is "needs you", not a broken send.
 * @property {(notice: BlockedNotice) => void} [notify] - called once when a run becomes blocked
 * @property {number} [blockedPollMs=5000] - how often to re-check a blocked page
 * @property {number} [maxBlockedMs=900000] - give up after the page stays blocked this long
 * @property {number} [composerWaitMs=20000] - how long a page just opened may take to mount its input box
 * @property {number} [composerRetryMs=1500] - delay between sends while that input box is missing
 * @property {(ms: number) => Promise<void>} [sleep]
 * @property {() => number} [now]
 *
 * @typedef {{ botId: string | null, botName: string | null, platform: string, reason: string }} BlockedNotice
 * @typedef {{ onBlocked?: (reason: string) => void, onUnblocked?: () => void }} WaitHooks
 *
 * @typedef {{ agent?: { id: string } | null, task?: { id: string, title?: string } | null, files?: string[], newChat?: boolean }} RunContext
 */

/**
 * True when a run failed because the page had no input box to type into.
 * @param {import('@nomad/core').UnitResult<unknown>} res
 */
function isMissingComposer(res) {
  return (
    !res.success &&
    res.errorCode === ErrorCodes.BOT_INJECT_FAILED_006 &&
    /input (element )?not found/i.test(res.message || '')
  );
}

/**
 * @param {WebviewTaskRunnerDeps} deps
 */
function createWebviewTaskRunner(deps) {
  /** @type {Map<string, Promise<unknown>>} */
  const queues = new Map();
  const botAware = Boolean(deps.roster && deps.openChat && deps.currentUrl);
  const blockedPollMs = deps.blockedPollMs ?? DEFAULT_BLOCKED_POLL_MS;
  const maxBlockedMs = deps.maxBlockedMs ?? DEFAULT_MAX_BLOCKED_MS;
  const sleep = deps.sleep || ((/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms)));
  const now = deps.now || Date.now;
  const composerWait = {
    waitMs: deps.composerWaitMs ?? DEFAULT_COMPOSER_WAIT_MS,
    pollMs: deps.composerRetryMs ?? DEFAULT_COMPOSER_RETRY_MS,
    now,
    sleep,
  };

  /**
   * Chains work per platform: one webview can only hold one conversation turn at a time.
   * @template T
   * @param {string} platform
   * @param {() => Promise<T>} work
   * @returns {Promise<T>}
   */
  function enqueue(platform, work) {
    const previous = queues.get(platform) || Promise.resolve();
    const next = previous.then(work, work);
    queues.set(
      platform,
      next.catch(() => undefined),
    );
    return next;
  }

  /**
   * Waits for the reply. A blocked page (usage limit, signed out) does not fail the run:
   * the user is told once and the wait continues until the page recovers or the budget ends.
   * @param {string} platform
   * @param {ReplySnapshot} previous
   * @param {WaitHooks} hooks
   */
  async function waitForReply(platform, previous, hooks) {
    /** @type {number | null} */
    let blockedSince = null;
    for (;;) {
      const reply = await deps.awaitSettled(platform, { previous });
      if (!reply.blocked && blockedSince !== null) {
        blockedSince = null;
        hooks.onUnblocked?.();
      }
      if (reply.settled) return ok({ text: reply.text });
      if (reply.dropped) {
        return err(ErrorCodes.BOT_INJECT_FAILED_006, `${platform} dropped the prompt`, {
          dropped: true,
        });
      }
      if (!reply.blocked) {
        return err(ErrorCodes.BOT_RESPONSE_TIMEOUT_005, `${platform} did not finish replying`, {
          partialText: reply.text,
        });
      }
      const reason = reply.reason || 'needs attention';
      if (blockedSince === null) {
        blockedSince = now();
        hooks.onBlocked?.(reason);
      }
      if (now() - blockedSince >= maxBlockedMs) {
        return err(ErrorCodes.BOT_RESPONSE_TIMEOUT_005, `${platform} stayed blocked: ${reason}`, {
          blocked: true,
          reason,
        });
      }
      await sleep(blockedPollMs);
    }
  }

  /**
   * @param {string} platform
   * @param {string} prompt
   * @param {WaitHooks} [hooks]
   * @param {string[]} [files]
   */
  async function injectAndWait(platform, prompt, hooks = {}, files) {
    const first = await sendAndWait(platform, prompt, hooks, files);
    // A prompt the page dropped never reached the platform, so sending it again cannot repeat it.
    const dropped = !first.success && /** @type {any} */ (first.details)?.dropped;
    return dropped ? sendAndWait(platform, prompt, hooks, files) : first;
  }

  /**
   * A send that fails on a page that needs a person (signed out, usage limit) did not break: the
   * page is blocked. Say so, so the bot turns "needs you" instead of "unknown". The message leaves
   * out the injector's own error on purpose: "input not found" would send the bot to a new chat.
   * @param {string} platform
   * @param {string} detail
   * @param {WaitHooks} hooks
   */
  async function injectFailure(platform, detail, hooks) {
    /** @type {{ blocked: boolean, reason?: string }} */
    let verdict = { blocked: false };
    try {
      if (deps.checkBlocked) verdict = await deps.checkBlocked(platform);
    } catch {
      // A check that could not run is not a blocked page.
    }
    if (!verdict.blocked) {
      return err(ErrorCodes.BOT_INJECT_FAILED_006, `Injecting into ${platform} failed: ${detail}`);
    }
    const reason = verdict.reason || 'needs attention';
    hooks.onBlocked?.(reason);
    return err(
      ErrorCodes.BOT_INJECT_FAILED_006,
      `Injecting into ${platform} failed: blocked (${reason})`,
      {
        blocked: true,
        reason,
      },
    );
  }

  /**
   * @param {string} platform
   * @param {string} prompt
   * @param {WaitHooks} hooks
   * @param {string[]} [files]
   */
  async function sendAndWait(platform, prompt, hooks, files) {
    /** @type {WaitHooks} */
    const waitHooks = {
      onBlocked: (reason) => {
        deps.notify?.({ botId: null, botName: null, platform, reason });
      },
      ...hooks,
    };
    if (Array.isArray(files) && files.length > 0) {
      if (!deps.uploadFiles) {
        return err(
          ErrorCodes.BOT_INJECT_FAILED_006,
          `File upload is not configured for ${platform}`,
        );
      }
      const uploaded = await deps.uploadFiles(platform, files);
      if (!uploaded?.ok) {
        return injectFailure(
          platform,
          uploaded?.error || 'file upload failed',
          waitHooks,
        );
      }
    }
    const previous = deps.readReply
      ? await deps.readReply(platform)
      : { text: '', count: null, countOf: null };
    let injected;
    try {
      // A chat opened for a bot has only just started loading, so its input box can be late.
      injected = await dispatchUntilComposerReady(
        () => deps.inject(platform, prompt),
        [platform],
        composerWait,
      );
    } catch (e) {
      return injectFailure(platform, e instanceof Error ? e.message : String(e), waitHooks);
    }
    const delivery = /** @type {{ ok?: boolean, error?: string } | undefined} */ (
      injected?.[platform]
    );
    if (!delivery?.ok) {
      return injectFailure(platform, delivery?.error || 'platform view unavailable', waitHooks);
    }

    return waitForReply(platform, previous, waitHooks);
  }

  /**
   * Opens the bot's conversation. Returns whether the persona must be sent (a new chat).
   * @param {import('@nomad/core').Bot} bot
   * @param {string} platform
   * @param {{ newChat?: boolean }} [options]
   * @returns {Promise<import('@nomad/core').UnitResult<{ freshChat: boolean }>>}
   */
  async function openBotChat(bot, platform, options = {}) {
    const roster = /** @type {import('@nomad/core').BotRoster} */ (deps.roster);
    const openChat = /** @type {NonNullable<WebviewTaskRunnerDeps['openChat']>} */ (deps.openChat);
    const currentUrl = /** @type {NonNullable<WebviewTaskRunnerDeps['currentUrl']>} */ (
      deps.currentUrl
    );
    const boundUrl = options.newChat ? null : bot.canonicalChat?.url || null;

    if (boundUrl) {
      const opened = await openChat(platform, boundUrl);
      const landed = opened.ok ? await currentUrl(platform) : null;
      if (opened.ok && isSameConversation(landed, boundUrl)) {
        return ok({ freshChat: false });
      }
      roster.bindCanonicalChat(bot.id, { platform, url: null });
      roster.appendTimeline(bot.id, {
        type: 'chat-rebound',
        summary: `Conversation ${boundUrl} did not open (landed on ${landed || 'nothing'}); starting a new one`,
      });
    }

    const opened = await openChat(platform, null);
    if (!opened.ok) {
      return err(
        ErrorCodes.BOT_INJECT_FAILED_006,
        `Could not open a new ${platform} chat: ${opened.error || 'unknown error'}`,
      );
    }
    return ok({ freshChat: true });
  }

  /**
   * @param {string} platform
   * @param {string} prompt
   * @param {RunContext} context
   */
  async function runForBot(platform, prompt, context) {
    const roster = /** @type {import('@nomad/core').BotRoster} */ (deps.roster);
    const botRes = roster.getAgent(/** @type {{ id: string }} */ (context.agent).id);
    if (!botRes.success) return injectAndWait(platform, prompt);
    const bot = /** @type {import('@nomad/core').Bot} */ (botRes.data);
    const boundElsewhere = bot.canonicalChat && bot.canonicalChat.platform !== platform;
    if (boundElsewhere) return injectAndWait(platform, prompt);

    roster.setBotState(bot.id, BOT_STATE.WORKING);
    const chat = await openBotChat(bot, platform, { newChat: context.newChat });
    if (!chat.success) {
      roster.setBotState(bot.id, BOT_STATE.UNKNOWN);
      return chat;
    }
    /** @type {WaitHooks} */
    const hooks = {
      onBlocked: (reason) => {
        roster.setBotState(bot.id, BOT_STATE.BLOCKED);
        roster.appendTimeline(bot.id, { type: 'state', summary: `Blocked: ${reason}` });
        deps.notify?.({ botId: bot.id, botName: bot.displayName || bot.name, platform, reason });
      },
      onUnblocked: () => {
        roster.setBotState(bot.id, BOT_STATE.WORKING);
      },
    };
    const withPersona = (/** @type {boolean} */ fresh) =>
      fresh && bot.persona ? `${bot.persona}\n\n---\n\n${prompt}` : prompt;
    let freshChat = chat.data.freshChat;
    let res = await injectAndWait(platform, withPersona(freshChat), hooks, context.files);

    // A conversation the account can no longer see can keep its URL (Grok does), so the open
    // looked fine; a page with no input box is that case, and a new chat is the way out.
    if (!freshChat && isMissingComposer(res)) {
      roster.bindCanonicalChat(bot.id, { platform, url: null });
      roster.appendTimeline(bot.id, {
        type: 'chat-rebound',
        summary: `Conversation ${bot.canonicalChat?.url} has no input box; starting a new one`,
      });
      const opened = await /** @type {NonNullable<WebviewTaskRunnerDeps['openChat']>} */ (
        deps.openChat
      )(platform, null);
      if (!opened.ok) {
        roster.setBotState(bot.id, BOT_STATE.UNKNOWN);
        return err(
          ErrorCodes.BOT_INJECT_FAILED_006,
          `Could not open a new ${platform} chat: ${opened.error || 'unknown error'}`,
        );
      }
      freshChat = true;
      res = await injectAndWait(platform, withPersona(true), hooks, context.files);
    }

    if (freshChat) {
      const landed =
        await /** @type {NonNullable<WebviewTaskRunnerDeps['currentUrl']>} */ (deps.currentUrl)(
          platform,
        );
      if (isConversationUrl(platform, landed)) {
        roster.bindCanonicalChat(bot.id, { platform, url: landed });
      }
    }
    const stillBlocked =
      !res.success &&
      Boolean(/** @type {{ blocked?: boolean } | undefined} */ (res.details)?.blocked);
    if (!stillBlocked) {
      roster.setBotState(bot.id, res.success ? BOT_STATE.DONE : BOT_STATE.UNKNOWN);
    }
    if (context.task) {
      roster.appendTimeline(bot.id, {
        type: 'task',
        taskId: context.task.id,
        summary: `${res.success ? 'Finished' : 'Failed'}: ${context.task.title || context.task.id}`,
      });
    }
    return res;
  }

  return {
    /**
     * @param {string} platform
     * @param {string} prompt
     * @param {RunContext} [context]
     */
    run(platform, prompt, context = {}) {
      return enqueue(platform, async () => {
        if (botAware && context.agent) {
          return runForBot(platform, prompt, context);
        }
        if (context.newChat && deps.openChat) {
          const opened = await deps.openChat(platform, null);
          if (!opened?.ok) {
            return err(
              ErrorCodes.BOT_INJECT_FAILED_006,
              `Could not open a new ${platform} chat: ${opened?.error || 'unknown error'}`,
            );
          }
        }
        return injectAndWait(platform, prompt, {}, context.files);
      });
    },
  };
}

module.exports = {
  createWebviewTaskRunner,
};
