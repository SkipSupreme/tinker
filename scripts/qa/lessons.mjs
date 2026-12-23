#!/usr/bin/env node
// Takes lessons the way a learner does: works every widget, gets every question
// wrong and then right, and finishes. Then does the walk again on a phone.
//   node scripts/qa/lessons.mjs [--base URL] [--only slug,slug] [--workers 4] [--browser webkit] [--part 2/6]
//     --quick        skip the widgets, only walk the steps and questions
//     --shots DIR    save a picture of every step
//     --out FILE     save the findings as JSON
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { exercise, tick } from './exercise.mjs';
import { answer } from './learner.mjs';
import { lessons } from './lessons-in-repo.mjs';
import { collector, launch, picture, runAll, share } from './run.mjs';

const str = { type: 'string' };
const { values: args } = parseArgs({ options: { base: str, only: str, workers: str, browser: str, shots: str, out: str, part: str, quick: { type: 'boolean' } } });
const BASE = args.base ?? 'https://learntinker.com';
const probe = { path: fileURLToPath(new URL('./probe.js', import.meta.url)) };
const DESKTOP = { width: 1100, height: 1000 };
const PHONE = { width: 375, height: 760 };
const SMALLEST = { width: 320, height: 640 };
if (args.shots) mkdirSync(args.shots, { recursive: true });

async function take(browser, { slug, widgets }) {
  const { issues, add } = collector();
  let where = 'load';
  const fail = (type) => (detail) => add(where, [{ type, detail }]);
  const measure = async (el, ...checks) => { for (const check of checks) add(where, await el.evaluate((n, c) => window.__qa[c](n), check)); };

  /** The first step, in a browser that has never been here. */
  async function open(viewport) {
    where = 'load';
    const context = await browser.newContext({ viewport, reducedMotion: 'reduce', hasTouch: true });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.addInitScript(probe);
    page.on('pageerror', (e) => fail('exception')(e.message.split('\n')[0].slice(0, 200)));
    page.on('console', (m) => m.type() === 'error' && fail('console-error')(m.text().split('\n')[0].slice(0, 200)));
    page.on('response', (r) => r.status() >= 400 && fail('failed-request')(`${r.status()} ${new URL(r.url()).pathname}`));
    const res = await page.goto(`${BASE}/lessons/${slug}/`, { waitUntil: 'load' });
    if (!res?.ok()) throw new Error(`HTTP ${res?.status()}`);
    await page.waitForSelector('[data-step][data-state="open"]');
    await page.evaluate(() => document.fonts.ready);
    const found = await page.locator('[data-step] astro-island').count();
    if (found !== widgets.length) fail('missing-widget')(`the lesson has ${widgets.length} widgets and the page has ${found}`);
    return page;
  }

  /** Waits until the widgets of a step are running, and makes sure there is something to see. */
  async function start(step) {
    const islands = step.locator('astro-island');
    for (let w = 0; w < await islands.count(); w++) {
      await islands.nth(w).scrollIntoViewIfNeeded();
      const runs = await islands.nth(w).evaluate((el) => new Promise((done) => {
        const until = performance.now() + 7000;
        const look = () => {
          if (!el.hasAttribute('ssr')) done(true);
          else if (performance.now() > until) done(false);
          else requestAnimationFrame(look);
        };
        look();
      }));
      if (!runs) fail('never-hydrated')(`widget ${w + 1} never started`);
      else if (!(await islands.nth(w).evaluate((el) => window.__qa.drawn(el)))) fail('empty-widget')(`widget ${w + 1} shows nothing`);
    }
    return islands;
  }

  /** From the first step to the last. `look` sees each one while it is open, and again once its question is answered. */
  async function walk(page, on, look) {
    const steps = page.locator('[data-step]');
    for (let i = 0; i < await steps.count(); i++) {
      const step = steps.nth(i);
      const title = await step.locator('.step-title').first().innerText({ timeout: 500 }).catch(() => '');
      const at = `${on} step ${i + 1} "${title.trim()}"`;
      where = at;
      if (await step.getAttribute('data-state') !== 'open') return fail('stuck')('this step did not open');
      const islands = await start(step);
      await tick(page, 200);
      await look(step, i, islands);
      if (await step.locator('.ask').count()) {
        await answer(step, fail('question'));
        where = `${at}, answered`;
        await look(step, i);
        await step.locator('[data-onward]').click();
      } else {
        await step.locator('[data-continue]').click();
      }
    }
    where = `${on} finish`;
    if (!(await page.locator('[data-finish]').isVisible())) fail('stuck')('the lesson did not finish');
  }

  let links = [];
  let page;
  try {
    page = await open(DESKTOP);
    await walk(page, 'desktop', async (step, i, islands) => {
      if (args.shots) await picture(step, `${args.shots}/${slug}.${String(i + 1).padStart(2, '0')}${islands ? '' : 'b'}.png`);
      await measure(step, 'layout', 'names');
      if (args.quick || !islands) return;
      const at = where;
      for (let w = 0; w < await islands.count(); w++) await exercise(page, islands.nth(w), (inside, list) => add(`${at}, ${inside}`, list), { themes: false });
    });
    links = await page.locator('main a[href]').evaluateAll((as) => as.map((a) => a.href));
    for (const theme of ['light', 'dark']) {
      where = `${theme} theme`;
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      // Contrast is read from what is on screen, so go down the page.
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < height; y += DESKTOP.height - 120) {
        await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
        await tick(page, 30);
        await measure(page.locator('.lesson'), 'contrast');
      }
    }
    await page.context().close();

    page = await open(PHONE);
    await walk(page, 'phone', async (step, i, islands) => {
      if (args.shots) await picture(step, `${args.shots}/${slug}.${String(i + 1).padStart(2, '0')}${islands ? '' : 'b'}.phone.png`);
      await measure(step, 'layout', 'touch');
      const at = where;
      where = at.replace('phone', '320px');
      await page.setViewportSize(SMALLEST);
      await tick(page, 120);
      await measure(step, 'layout');
      await page.setViewportSize(PHONE);
      where = at;
    });
    await measure(page.locator('[data-finish]'), 'layout', 'touch');
  } catch (e) {
    fail('walk-crashed')(String(e.message).split('\n')[0].slice(0, 200));
  } finally {
    await page?.context().close();
  }
  return { slug, links, issues };
}

const started = Date.now();
const browser = await launch(args.browser);
const results = await runAll(share(lessons(args.only?.split(',')), args.part), args.workers ?? 4, (lesson) => take(browser, lesson));
await browser.close();

const linkedFrom = new Map();
for (const r of results) for (const href of new Set(r.links)) linkedFrom.set(href.split('#')[0], r);
for (const [href, r] of linkedFrom) {
  if (!href.startsWith(BASE) || /\/(auth|me|review)\b/.test(href)) continue;
  const res = await fetch(href, { method: 'HEAD' }).catch(() => null);
  if (!res?.ok) r.issues.push({ where: 'links', type: 'broken-link', detail: `${href} (${res?.status ?? 'no answer'})` });
}

results.sort((a, b) => a.slug.localeCompare(b.slug));
for (const r of results) delete r.links;
if (args.out) writeFileSync(args.out, JSON.stringify(results, null, 1));
const bad = results.filter((r) => r.issues.length);
for (const r of bad) {
  console.log(`\n${r.slug}: ${r.issues.length}`);
  for (const i of r.issues) console.log(`  [${i.where}] ${i.type}: ${i.detail}`);
}
console.log(`\n${results.length - bad.length} of ${results.length} lessons clean, ${Math.round((Date.now() - started) / 1000)}s, ${BASE}`);
process.exitCode = bad.length ? 1 : 0;
