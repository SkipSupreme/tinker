#!/usr/bin/env node
// Loads every widget on the bench, works every control on it, and reports what
// broke. A widget that lessons use in several ways is checked in each of them.
// Start the bench first with `pnpm bench`.
//   node scripts/qa/widgets.mjs [--only A,B] [--lessons slug,slug] [--workers 4] [--out file.json] [--browser webkit] [--part 2/6]
//   node scripts/qa/widgets.mjs --only 'WaveLab&props={"show":"match"}'
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { exercise, slide, tick } from './exercise.mjs';
import { ROOT, targets, urlFor } from './on-bench.mjs';
import { collector, launch, runAll, share } from './run.mjs';

const str = { type: 'string' };
const { values: args } = parseArgs({ options: { only: { ...str, multiple: true }, lessons: str, out: str, browser: str, workers: str, part: str } });

async function sweep(browser, name) {
  const { issues, add } = collector();
  // hasTouch makes (pointer: coarse) styles apply, which is what a phone gets.
  const page = await browser.newPage({ viewport: { width: 1280, height: 1100 }, reducedMotion: 'reduce', hasTouch: true });
  let where = 'load';
  page.on('pageerror', (e) => add(where, [{ type: 'exception', detail: e.message.split('\n')[0].slice(0, 160) }]));
  page.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && add(where, [{ type: 'console-error', detail: m.text().split('\n')[0].slice(0, 160) }]));
  page.on('response', (r) => r.status() >= 400 && !r.url().endsWith('/favicon.ico') && add(where, [{ type: 'failed-request', detail: `${r.status()} ${new URL(r.url()).pathname}` }]));
  page.on('requestfailed', (r) => !/ABORTED|cancel/i.test(r.failure()?.errorText ?? '') && add(where, [{ type: 'failed-request', detail: `${r.failure()?.errorText} ${new URL(r.url()).pathname}` }]));
  await page.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: 'null' }));
  await page.addInitScript({ path: fileURLToPath(new URL('./probe.js', import.meta.url)) });

  try {
    const res = await page.goto(urlFor(name), { waitUntil: 'load', timeout: 25_000 });
    if (!res?.ok()) return { name, issues: [{ where, type: 'missing-page', detail: `HTTP ${res?.status()}` }] };
    await page.waitForSelector(`${ROOT}[data-ready]`, { timeout: 15_000 }).catch(() => add('load', [{ type: 'never-hydrated', detail: 'it did not start within 15 seconds' }]));
    await page.evaluate(() => document.fonts.ready);
    if (!await page.evaluate(() => [...document.fonts].some((f) => f.status === 'loaded'))) add('load', [{ type: 'no-fonts', detail: 'the fonts did not load, so sizes and overlaps are off' }]);
    await tick(page, 250);
    const root = page.locator(ROOT).first();
    const ask = (fn) => root.evaluate((el, f) => window.__qa[f](el), fn);
    if (!(await ask('drawn'))) return { name, issues: [{ where, type: 'empty-widget', detail: 'nothing to see, so nothing was checked' }, ...issues] };
    add('desktop', await ask('layout'));
    add('desktop', await ask('names'));

    await exercise(page, root, add);

    where = 'phone';
    await page.setViewportSize({ width: 375, height: 760 });
    await tick(page, 160);
    add('phone', await ask('layout'));
    add('phone', await ask('touch'));
    await slide(page, root, (at, list) => add(`phone, ${at}`, list));
    if (args.browser !== 'webkit') await dragByFinger(page, root, add);
  } catch (e) {
    add(where, [{ type: 'sweep-crashed', detail: String(e.message).split('\n')[0].slice(0, 160) }]);
  } finally {
    await page.close().catch(() => {});
  }
  return { name, issues };
}

/**
 * A browser cancels a drag it takes for scrolling, and a mouse never shows that.
 * Wherever a mouse can move a handle, a finger has to be able to as well.
 */
async function dragByFinger(page, root, add) {
  const finger = await page.context().newCDPSession(page);
  const touch = (type, x, y) => finger.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const byMouse = { down: () => page.mouse.down(), move: (x, y) => page.mouse.move(x, y), up: () => page.mouse.up() };
  const byFinger = { down: (x, y) => touch('touchStart', x, y), move: (x, y) => touch('touchMove', x, y), up: () => touch('touchEnd') };
  const handles = root.locator('.mafs-movable-point:visible, [role=slider]:not(input):not(.mafs-movable-point):visible');

  for (let i = 0; i < Math.min(await handles.count(), 5); i++) {
    const handle = handles.nth(i);
    // Where it is inside the widget, so that a page that scrolls doesn't look like a drag.
    const place = () => handle.evaluate((n, r) => { const [b, o] = [n.getBoundingClientRect(), r.getBoundingClientRect()]; return [b.left + b.width / 2 - o.left, b.top + b.height / 2 - o.top]; }, rootHandle);
    const rootHandle = await root.elementHandle();
    /** How far the handle follows a short drag in one direction. */
    const follow = async (by, [dx, dy]) => {
      const { x, y } = await handle.evaluate((n) => { n.scrollIntoView({ block: 'center' }); const b = n.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
      const from = await place();
      await page.mouse.move(x, y);
      await by.down(x, y);
      // A browser makes up its mind about scrolling over the first few moves.
      for (let step = 1; step <= 5; step++) { await by.move(x + dx * step, y + dy * step); if (by === byFinger) await tick(page, 8); }
      await tick(page, 25);
      const to = await place();
      await by.move(x, y);
      await by.up();
      return dx ? (to[0] - from[0]) / dx : (to[1] - from[1]) / dy;
    };
    for (const way of [[6, 0], [-6, 0], [0, 6], [0, -6]]) {
      const [mouse, thumb] = [await follow(byMouse, way).catch(() => 0), await follow(byFinger, way).catch(() => 0)];
      if (mouse > 1.5 && thumb < mouse / 2) { add('phone', [{ type: 'finger-loses-grip', detail: `"${await handle.getAttribute('aria-label').catch(() => '')}" follows a mouse ${way[0] ? 'sideways' : 'up and down'} and not a finger` }]); break; }
    }
  }
}

const started = Date.now();
const browser = await launch(args.browser);
const results = await runAll(share(targets(args), args.part), args.workers ?? 4, (name) => sweep(browser, name));
await browser.close();
results.sort((a, b) => a.name.localeCompare(b.name));
if (args.out) writeFileSync(args.out, JSON.stringify(results, null, 1));

const bad = results.filter((r) => r.issues.length);
for (const { name, issues } of bad) {
  console.log(`\n${name}: ${issues.length}`);
  for (const i of issues) console.log(`  [${i.where}] ${i.type}: ${i.detail}`);
}
const kinds = Map.groupBy(bad.flatMap(({ name, issues }) => [...new Set(issues.map((i) => i.type))].map((type) => ({ type, name }))), (found) => found.type);
if (bad.length) console.log(`\nwidgets affected: ${[...kinds].map(([type, names]) => `${type} ${names.length}`).join(', ')}`);
console.log(`\n${results.length - bad.length} of ${results.length} clean, ${Math.round((Date.now() - started) / 1000)}s`);
process.exitCode = bad.length ? 1 : 0;
