// What the sweeps share.
import { chromium, webkit } from '@playwright/test';

export const launch = (browser = 'chromium') => {
  const engine = { chromium, webkit }[browser];
  if (!engine) throw new Error(`--browser has to be chromium or webkit, not ${browser}`);
  return engine.launch();
};

/**
 * Hands `fail` whatever a page throws, from the next page it opens on.
 *
 * A chart takes its height from its width, so the observer that told it the width has more
 * to say in the same frame. The browser reports that as an error, delivers the rest a frame
 * later, and nothing is lost ("deliver resize loop error" in https://www.w3.org/TR/resize-observer/).
 * It only counts when it doesn't stop, because then the widget flickers. The page counts these
 * itself. With 95 of them in December 2026, Playwright passed on one from WebKit and none from Chromium.
 */
export async function onException(page, fail) {
  page.on('pageerror', ({ message }) => {
    const [line] = message.split('\n');
    if (!line.startsWith('ResizeObserver loop')) fail(line.slice(0, 200));
  });
  await page.addInitScript(() => {
    let inARow = 0;
    let last = 0;
    /** What changed size last. */
    let who;
    const Native = ResizeObserver;
    window.ResizeObserver = class extends Native {
      constructor(tell) {
        super((entries, observer) => {
          who = entries.at(-1).target;
          tell(entries, observer);
        });
      }
    };
    /** The widget's file, on a lesson page. On the bench there is only one. */
    const nameOf = (el) => /[^/]+(?=\.svelte|\.[\w-]+\.js)/.exec(el.closest('astro-island')?.getAttribute('component-url') ?? '')?.[0] ?? `<${el.localName}>`;
    addEventListener('error', ({ message }) => {
      if (!message?.startsWith('ResizeObserver loop')) return;
      inARow = performance.now() - last < 250 ? inARow + 1 : 1;
      last = performance.now();
      if (inARow === 20) setTimeout(() => { throw new Error(`${nameOf(who)} changes its own size over and over`); });
    });
  });
}

/** One machine's part of the work. With 2/5 it's every fifth target, from the second one on. */
export function share(targets, part = '1/1') {
  const [mine, of] = part.split('/').map(Number);
  if (!Number.isInteger(mine) || !Number.isInteger(of) || mine < 1 || mine > of) throw new Error(`--part has to look like 2/5, not ${part}`);
  return targets.filter((_, i) => i % of === mine - 1);
}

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
