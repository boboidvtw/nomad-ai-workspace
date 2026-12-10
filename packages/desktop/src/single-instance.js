/**
 * One Studio per profile. Two Electron processes on the same user data directory fight over
 * its storage (Chromium resets the quota and service-worker databases it cannot open), and
 * both would run the same schedules and bot deliveries, so prompts reach the AI accounts twice.
 * The bridge also moves to the next free port when 8765 is taken, so a second instance looks
 * healthy instead of failing. Seen on 2026-12-10 when Studio was started twice from the repo.
 */

/**
 * @typedef {Object} SingleInstanceApp
 * @property {() => boolean} requestSingleInstanceLock
 * @property {() => void} quit
 * @property {(event: 'second-instance', listener: () => void) => unknown} on
 */

/**
 * Takes the profile's single-instance lock. Without it this process quits; with it, a later
 * launch only brings this window forward.
 * @param {SingleInstanceApp} app
 * @param {() => void} onSecondInstance - shows the existing window
 * @param {Record<string, string | undefined>} [env]
 * @returns {boolean} whether this process should start Studio
 */
function claimSingleInstance(app, onSecondInstance, env = process.env) {
  // For tests that start Studio on a throwaway profile next to a running one.
  if (env.NOMAD_ALLOW_MULTIPLE_INSTANCES === '1') return true;
  if (!app.requestSingleInstanceLock()) {
    console.warn('[Nomad Desktop] Studio is already running on this profile; showing that window.');
    app.quit();
    return false;
  }
  app.on('second-instance', onSecondInstance);
  return true;
}

module.exports = { claimSingleInstance };
