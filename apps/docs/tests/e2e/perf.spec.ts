import { expect, test } from './site';

/**
 * What the site is like on a cheap phone with a slow connection. The numbers for
 * both are the ones Lighthouse uses for its mobile score.
 *
 *   pnpm test:perf                                     the build on this machine
 *   BASE_URL=https://learntinker.com pnpm test:perf    the real site
 *
 * It only runs when asked, because a busy machine makes any page look slow.
 */
const PHONE = { processor: 4, connection: { offline: false, latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8 } };
const BUDGET = { painted: 2500, works: 3500, answers: 200 };

const PAGES = [
  { name: 'home', path: '/', slider: /surfboard/ },
  { name: 'the first lesson', path: '/lessons/quantities-live-on-a-line/', slider: /./ },
];

for (const { name, path, slider } of PAGES) {
  test(`${name} is quick on a slow phone`, async ({ page }) => {
    test.skip(process.env.RUN_PERF !== '1', 'pnpm test:perf runs this one');
    test.setTimeout(60_000);
    const devtools = await page.context().newCDPSession(page);
    await devtools.send('Network.enable');
    await devtools.send('Network.emulateNetworkConditions', PHONE.connection);
    await devtools.send('Emulation.setCPUThrottlingRate', { rate: PHONE.processor });
    await page.addInitScript(() => {
      // Not 0, which would pass if the browser never said.
      const seen = { painted: NaN, answers: NaN };
      Object.assign(window, { seen });
      new PerformanceObserver((list) => (seen.painted = list.getEntries().at(-1)!.startTime)).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((list) => (seen.answers = Math.max(seen.answers || 0, ...list.getEntries().map((e) => e.duration)))).observe({
        type: 'event',
        durationThreshold: 16,
      } as PerformanceObserverInit);
    });

    await page.goto(path);
    const handle = page.getByRole('slider', { name: slider }).first();
    await expect(page.locator('astro-island[ssr]', { has: handle })).toHaveCount(0);
    const works = await page.evaluate(() => performance.now());
    await handle.focus();
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowRight']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(250);
    }
    const seen = await page.evaluate(() => (window as unknown as { seen: { painted: number; answers: number } }).seen);
    const took = { ...seen, works };
    console.log(name, Object.fromEntries(Object.entries(took).map(([what, ms]) => [what, `${Math.round(ms)} ms`])));
    for (const what of ['painted', 'works', 'answers'] as const) expect.soft(took[what], what).toBeLessThan(BUDGET[what]);
  });
}
