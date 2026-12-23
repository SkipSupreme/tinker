#!/usr/bin/env node
// Loads every widget on the bench, works every control on it, and reports what broke.
// Start the bench first with `pnpm bench`.
//   node scripts/qa/widgets.mjs [--only A,B] [--workers 5] [--out file.json] [--browser webkit]
import { chromium, webkit } from '@playwright/test';
import { readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { exercise, tick } from './exercise.mjs';

const str = { type: 'string' };
const { values: args } = parseArgs({ options: { only: str, out: str, browser: str, workers: str } });
const BASE = 'http://127.0.0.1:4400';
const pathFor = (name) => `/?w=${name}`;
const demos = fileURLToPath(new URL('../../apps/docs/src/components/demos/', import.meta.url));
const NEEDS_GPU = new Set(['M18ForwardSmoke', 'M18TrainSmoke', 'M18TwinSeedSmoke', 'RunnerPanel', 'CreditsRollPanel']);
const names = args.only ? args.only.split(',') : readdirSync(demos).filter((f) => f.endsWith('.svelte')).map((f) => f.slice(0, -7));
const ROOT = '[data-qa-root]';

async function sweep(browser, name) {
  const issues = [];
  const add = (where, list) => { for (const i of list) if (!issues.some((k) => k.type === i.type && k.detail === i.detail)) issues.push({ where, ...i }); };
  // hasTouch makes (pointer: coarse) styles apply, which is what a phone gets.
  const page = await browser.newPage({ viewport: { width: 1280, height: 1100 }, reducedMotion: 'reduce', hasTouch: true });
  let where = 'load';
  page.on('pageerror', (e) => add(where, [{ type: 'exception', detail: e.message.split('\n')[0].slice(0, 160) }]));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) add(where, [{ type: 'console-error', detail: m.text().split('\n')[0].slice(0, 160) }]); });
  await page.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: 'null' }));
  await page.addInitScript({ path: fileURLToPath(new URL('./probe.js', import.meta.url)) });

  try {
    const res = await page.goto(BASE + pathFor(name), { waitUntil: 'load', timeout: 25_000 });
    if (!res?.ok()) return { name, issues: [{ where, type: 'missing-page', detail: `HTTP ${res?.status()}` }] };
    await page.waitForFunction((s) => { const w = document.querySelector(s); return w && !w.querySelector('astro-island[ssr]') && w.innerText.trim().length > 0; }, ROOT, { timeout: 12_000 }).catch(() => add('load', [{ type: 'never-hydrated', detail: 'still server HTML after 12s' }]));
    await page.evaluate(() => document.fonts.ready);
    await tick(page, 250);
    const parts = await page.locator(ROOT).first().evaluate((el) => el.querySelectorAll('svg, canvas, button, input, table, pre').length).catch(() => 0);
    if (parts === 0) return { name, issues: [{ where, type: 'empty-widget', detail: 'nothing rendered, so nothing was checked' }, ...issues] };

    const root = page.locator(ROOT).first();
    const ask = (fn) => root.evaluate((el, f) => window.__qa[f](el), fn);
    add('desktop', await ask('layout'));
    add('desktop', await ask('names'));

    await exercise(page, root, add);

    where = 'phone';
    await page.setViewportSize({ width: 375, height: 760 });
    await tick(page, 160);
    add('phone', await ask('layout'));
    add('phone', await ask('touch'));
  } catch (e) {
    add(where, [{ type: 'sweep-crashed', detail: String(e.message).split('\n')[0].slice(0, 160) }]);
  } finally {
    await page.close().catch(() => {});
  }
  return { name, issues };
}

const started = Date.now();
const browser = await (args.browser === 'webkit' ? webkit : chromium).launch();
const queue = [...names];
const results = [];
await Promise.all(Array.from({ length: Number(args.workers ?? 4) }, async () => {
  while (queue.length) results.push(await sweep(browser, queue.shift()));
}));
await browser.close();
results.sort((a, b) => a.name.localeCompare(b.name));
if (args.out) writeFileSync(args.out, JSON.stringify(results, null, 1));

const HARD = ['missing-page', 'empty-widget', 'never-hydrated', 'exception', 'console-error', 'broken-value', 'broken-geometry', 'dead-control', 'blocked-button', 'drag-drift', 'keyboard-dead', 'page-overflow', 'off-screen', 'text-overlap', 'text-clipped', 'tiny-text', 'low-contrast', 'raw-latex', 'unlabeled', 'scroll-trap', 'small-target', 'sweep-crashed'];
const count = Object.fromEntries(HARD.map((t) => [t, results.filter((r) => r.issues.some((i) => i.type === t)).length]));
console.log(`${results.length} widgets in ${Math.round((Date.now() - started) / 1000)}s from ${BASE}`);
console.log('widgets affected:', Object.entries(count).filter(([, n]) => n).map(([t, n]) => `${t} ${n}`).join(', ') || 'none');
console.log('clean:', results.filter((r) => !r.issues.length).length, '| GPU-dependent (no WebGPU in headless):', [...NEEDS_GPU].filter((n) => names.includes(n)).join(' '));
if (args.only) for (const r of results) { console.log(`\n${r.name}: ${r.issues.length ? `${r.issues.length} issues` : 'clean'}`); for (const i of r.issues) console.log(`  [${i.where}] ${i.type}: ${i.detail}`); }
