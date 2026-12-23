#!/usr/bin/env node
// Pictures of widgets from the bench, many to a sheet. Start the bench first with `pnpm bench`.
//   node scripts/qa/shots.mjs out.png BayesGrid 'GaussianForge@{"initialMu":2}' [--dark] [--phone] [--cols 2] [--webkit]
import { chromium, webkit } from '@playwright/test';
import { parseArgs } from 'node:util';

const flag = { type: 'boolean' };
const { values: args, positionals: [out, ...widgets] } = parseArgs({ allowPositionals: true, options: { dark: flag, phone: flag, webkit: flag, cols: { type: 'string' } } });
const width = args.phone ? 375 : 860;
const cols = Math.min(widgets.length, Number(args.cols ?? (args.phone ? 4 : 2)));

// The window is taller than any widget, because what's below it stays blank in a picture.
const browser = await (args.webkit ? webkit : chromium).launch();
const context = await browser.newContext({ viewport: { width, height: 2400 }, reducedMotion: 'reduce', hasTouch: !!args.phone });
const tiles = await Promise.all(widgets.map(async (w) => {
  const at = w.indexOf('@');
  const [name, props] = at === -1 ? [w, ''] : [w.slice(0, at), w.slice(at + 1)];
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log(`${name}: ${e.message}`));
  await page.goto(`http://127.0.0.1:4400/?${new URLSearchParams({ w: name, theme: args.dark ? 'dark' : 'light', ...(props && { props }) })}`);
  await page.waitForSelector('[data-ready]', { timeout: 15_000 }).catch(() => console.log(`${name}: did not start`));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(350);
  const image = await page.locator('#app').screenshot();
  await page.close();
  return `<figure style="break-inside:avoid;margin:0 0 8px;background:#fff"><figcaption style="background:#222;color:#fff;padding:3px 8px">${name}</figcaption><img style="width:100%;display:block" src="data:image/png;base64,${image.toString('base64')}"></figure>`;
}));
const sheet = await context.newPage();
await sheet.setViewportSize({ width: Math.min(1900, (width + 12) * cols), height: 600 });
await sheet.setContent(`<body style="margin:0;background:#888;font:600 15px sans-serif"><div style="columns:${cols};column-gap:8px;padding:6px">${tiles.join('')}</div></body>`);
await sheet.waitForTimeout(150);
await sheet.screenshot({ path: out, fullPage: true });
await browser.close();
