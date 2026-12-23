// What the sweeps share.
import { chromium, webkit } from '@playwright/test';

export const launch = (browser = 'chromium') => {
  const engine = { chromium, webkit }[browser];
  if (!engine) throw new Error(`--browser has to be chromium or webkit, not ${browser}`);
  return engine.launch();
};

/** Runs `job` on every target, a few at a time. Checking nothing is an error and not a pass. */
export async function runAll(targets, workers, job) {
  const atOnce = Number(workers);
  if (!Number.isInteger(atOnce) || atOnce < 1) throw new Error(`--workers has to be a whole number from 1 up, not ${workers}`);
  if (targets.length === 0) throw new Error('There is nothing to check.');
  const queue = [...targets];
  const results = [];
  await Promise.all(
    Array.from({ length: Math.min(atOnce, queue.length) }, async () => {
      while (queue.length) results.push(await job(queue.shift()));
    }),
  );
  return results;
}

const touch = new WeakMap();
/**
 * Saves a picture of a page or of something on it. After one that is taller than
 * the window, Chromium has forgotten about its touch screen, and everything that is
 * measured from then on has the styles for a mouse. So this switches it on again.
 */
export async function picture(what, path, options) {
  const page = what.page?.() ?? what;
  const hasTouch = page.context().browser().browserType().name() === 'chromium' && (await page.evaluate(() => navigator.maxTouchPoints > 0));
  await what.screenshot({ path, ...options });
  if (!hasTouch) return;
  // It lasts as long as the session does.
  if (!touch.has(page)) touch.set(page, await page.context().newCDPSession(page));
  await touch.get(page).send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
}

/** Keeps each finding once, with the place it first turned up. */
export function collector() {
  const issues = [];
  const add = (where, list) => {
    for (const i of list) if (!issues.some((k) => k.type === i.type && k.detail === i.detail)) issues.push({ where, ...i });
  };
  return { issues, add };
}
