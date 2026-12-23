#!/usr/bin/env node
// Takes lessons the way a learner does: works every widget, gets every question
// wrong and then right, and finishes. Then checks it all again on a phone.
//   node scripts/qa/lessons.mjs [--base URL] [--only slug,slug] [--workers 4] [--browser webkit]
//     --quick        skip the widgets, only walk the steps and questions
//     --shots DIR    save a picture of every step
//     --out FILE     save the findings as JSON
import { chromium, webkit } from '@playwright/test';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { exercise, tick } from './exercise.mjs';
import { answer } from './learner.mjs';

const str = { type: 'string' };
const { values: args } = parseArgs({ options: { base: str, only: str, workers: str, browser: str, shots: str, out: str, quick: { type: 'boolean' } } });
const BASE = args.base ?? 'https://learntinker.com';
const files = fileURLToPath(new URL('../../apps/docs/src/content/lessons/', import.meta.url));
const slugs = args.only ? args.only.split(',') : readdirSync(files).filter((f) => f.endsWith('.mdx')).map((f) => f.slice(0, -4));
const probe = { path: fileURLToPath(new URL('./probe.js', import.meta.url)) };
const DESKTOP = { width: 1100, height: 1000 };
const PHONE = { width: 375, height: 760 };
if (args.shots) mkdirSync(args.shots, { recursive: true });

async function take(browser, slug) {
  const issues = [];
  let where = 'load';
  const add = (at, list) => { for (const i of list) if (!issues.some((k) => k.type === i.type && k.detail === i.detail)) issues.push({ where: at, ...i }); };
  const fail = (type) => (detail) => add(where, [{ type, detail }]);
  const context = await browser.newContext({ viewport: DESKTOP, reducedMotion: 'reduce', hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.addInitScript(probe);
  page.on('pageerror', (e) => fail('exception')(e.message.split('\n')[0].slice(0, 200)));
  page.on('console', (m) => m.type() === 'error' && fail('console-error')(m.text().split('\n')[0].slice(0, 200)));
  page.on('response', (r) => r.status() >= 400 && fail('failed-request')(`${r.status()} ${new URL(r.url()).pathname}`));

  let links = [];
  try {
    const res = await page.goto(`${BASE}/lessons/${slug}/`, { waitUntil: 'load' });
    if (!res?.ok()) return { slug, links, issues: [{ where, type: 'missing-page', detail: `HTTP ${res?.status()}` }] };
    await page.waitForSelector('[data-step][data-state="open"]');
    await page.evaluate(() => document.fonts.ready);
    const steps = page.locator('[data-step]');
    const total = await steps.count();

    for (let i = 0; i < total; i++) {
      const step = steps.nth(i);
      where = `step ${i + 1} "${(await step.locator('.step-title').first().innerText({ timeout: 500 }).catch(() => '')).trim()}"`;
      if (await step.getAttribute('data-state') !== 'open') { fail('stuck')('this step did not open'); break; }
      const islands = step.locator('astro-island');
      for (let w = 0; w < await islands.count(); w++) {
        await islands.nth(w).scrollIntoViewIfNeeded();
        await islands.nth(w).evaluate((el) => new Promise((done, no) => {
          const t = setTimeout(() => no(new Error('widget never started')), 7000);
          const look = () => (el.hasAttribute('ssr') ? requestAnimationFrame(look) : (clearTimeout(t), done()));
          look();
        })).catch((e) => fail('never-hydrated')(e.message.split('\n')[0]));
      }
      await tick(page, 200);
      if (args.shots) await step.screenshot({ path: `${args.shots}/${slug}.${String(i + 1).padStart(2, '0')}.png` });
      for (const f of ['layout', 'names']) add(where, await step.evaluate((el, f) => window.__qa[f](el), f));
      if (!args.quick) {
        for (let w = 0; w < await islands.count(); w++) {
          const at = where;
          await exercise(page, islands.nth(w), (inside, list) => add(`${at}, ${inside}`, list), { themes: false });
        }
      }
      if (await step.locator('.ask').count()) {
        await answer(step, fail('question'));
        await step.locator('[data-onward]').click();
      } else {
        await step.locator('[data-continue]').click();
      }
    }

    where = 'finish';
    if (!(await page.locator('[data-finish]').isVisible())) fail('stuck')('the lesson did not finish');
    links = await page.locator('main a[href]').evaluateAll((as) => as.map((a) => a.href));

    const article = page.locator('.lesson');
    for (const theme of ['light', 'dark']) {
      where = `${theme} theme`;
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      // Contrast is read from what is on screen, so go down the page.
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < height; y += DESKTOP.height - 120) {
        await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
        await tick(page, 30);
        add(where, await article.evaluate((el) => window.__qa.contrast(el)));
      }
    }
    where = 'phone';
    await page.setViewportSize(PHONE);
    await tick(page, 400);
    for (const f of ['layout', 'touch']) add(where, await article.evaluate((el, f) => window.__qa[f](el), f));
  } catch (e) {
    fail('walk-crashed')(String(e.message).split('\n')[0].slice(0, 200));
  } finally {
    await context.close();
  }
  return { slug, links, issues };
}

const started = Date.now();
const browser = await (args.browser === 'webkit' ? webkit : chromium).launch();
const queue = [...slugs];
const results = [];
await Promise.all(Array.from({ length: Math.min(slugs.length, Number(args.workers ?? 4)) }, async () => {
  while (queue.length) results.push(await take(browser, queue.shift()));
}));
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
