#!/usr/bin/env node
// Makes public/og.png, the picture that shows up when someone shares a link.
// It is the home page hero with the buttons taken away.
//   node scripts/brand/og.mjs [--base URL]
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({ options: { base: { type: 'string', default: 'https://learntinker.com' } } });
const out = fileURLToPath(new URL('../../apps/docs/public/og.png', import.meta.url));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
await page.goto(args.base, { waitUntil: 'networkidle' });
await page.addStyleTag({
  content: `
    .site-header, .hero .start, .hero .caption { display: none !important; }
    .hero { min-height: 630px !important; }
    .hero h1 { max-width: 8.5em !important; font-size: 78px !important; }
    .hero .lede { max-width: 25em !important; font-size: 26px !important; }
    .hero .shell { max-width: none !important; padding: 30px 64px 0 !important; }
  `,
});
await page.evaluate(() => document.fonts.ready);
await page.evaluate(() => window.dispatchEvent(new Event('resize')));
await page.waitForTimeout(500);
// Off the flat spot, so the board has a slope worth reading.
await page.locator('.surf [role="slider"]').focus();
for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowRight');
await page.evaluate(() => document.activeElement.blur());
await page.waitForTimeout(500);
await page.screenshot({ path: out });
await browser.close();
console.log(out);
