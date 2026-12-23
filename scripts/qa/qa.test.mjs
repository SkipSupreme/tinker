// Plants broken controls and makes sure the sweeps catch them, and that they leave working ones alone.
//   node --test scripts/qa/qa.test.mjs
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { exercise } from './exercise.mjs';
import { compareIn } from './engines.mjs';
import { collector, launch, picture, runAll, share } from './run.mjs';

let browser;
let page;
before(async () => {
  browser = await launch();
  page = await browser.newPage({ viewport: { width: 400, height: 700 }, hasTouch: true });
  await page.addInitScript({ path: fileURLToPath(new URL('./probe.js', import.meta.url)) });
});
after(() => browser.close());

/** A chart with one handle, `at` along its track, that the arrow keys move when `works`. */
const point = (at, works = true) => `
  <svg width="300" height="60"><g class="mafs-movable-point" tabindex="0" role="slider" aria-label="Dot" transform="translate(${at} 30)"><circle r="22"/></g></svg>
  <script>{
    const dot = document.currentScript.previousElementSibling.firstElementChild;
    let x = ${at}, held = null;
    const go = (to) => { x = Math.max(30, Math.min(270, to)); dot.setAttribute('transform', 'translate(' + x + ' 30)'); };
    dot.onpointerdown = (e) => (held = e.clientX - x);
    addEventListener('pointermove', (e) => held !== null && go(e.clientX - held));
    addEventListener('pointerup', () => (held = null));
    if (${works}) dot.onkeydown = (e) => go(x + ({ ArrowRight: 9, ArrowLeft: -9 }[e.key] ?? 0));
  }</script>`;
const show = async (html) => {
  await page.goto('about:blank');
  await page.setContent(`<html data-theme="light"><body style="margin:0;font:16px sans-serif;color:#111;background:#fff"><div id="root">${html}</div></body></html>`);
  return page.locator('#root');
};
const worked = async (html) => {
  const { issues, add } = collector();
  await exercise(page, await show(html), add, { themes: false });
  return issues.map((i) => i.type);
};
const measured = async (check, html) => (await show(html)).evaluate((el, c) => window.__qa[c](el), check);
const types = async (check, html) => (await measured(check, html)).map((i) => i.type);

test('a slider that only changes its own number is dead', async () => {
  const slider = (rest) => `<label>Rate <input type="range" oninput="this.nextElementSibling.textContent = this.value; ${rest}"><output>50</output></label><p id="out">0</p>`;
  assert.deepEqual(await worked(slider('')), ['dead-control']);
  assert.deepEqual(await worked(slider('out.textContent = this.value * 2')), []);
});

test('a dropdown that does nothing is dead, also when it is folded away', async () => {
  const select = (handler) => `<details><summary>More</summary><select aria-label="Size" onchange="${handler}"><option>1</option><option>2</option></select></details><p id="out">0</p>`;
  assert.deepEqual(await worked(select('')), ['dead-control']);
  assert.deepEqual(await worked(select('out.textContent = this.value')), []);
});

test('a dropdown for something that is not running yet is not dead', async () => {
  const machine = (handler) => `<input type="range" value="0" aria-label="Ball" oninput="run()"><select aria-label="Rule" onchange="${handler}"><option>1</option><option>2</option></select><p id="out"></p>
    <script>const run = () => (out.textContent = document.querySelector('input').value === '100' ? 3 * document.querySelector('select').value : 'waiting'); run();</script>`;
  assert.deepEqual(await worked(machine('run()')), []);
  assert.deepEqual(await worked(machine('')), ['dead-control']);
});

test('a handle at the end of its track is not dead, and one without keys is', async () => {
  assert.deepEqual(await worked(point(270)), []);
  assert.deepEqual(await worked(point(30)), []);
  assert.deepEqual(await worked(point(150, false)), ['keyboard-dead']);
});

test('text has to be big enough and stay in its panel', async () => {
  assert.deepEqual(await types('layout', '<p style="font-size:11px">Small</p>'), ['tiny-text']);
  assert.deepEqual(await types('layout', '<p style="font-size:12px">Fine</p>'), []);
  assert.deepEqual(await types('layout', '<div class="widget" style="width:60px"><code style="white-space:nowrap">x = [[1, 2], [3, 4]]</code></div>'), ['sticks-out']);
});

test('text may scroll out of sight and may not be cut off, also by the box right around it', async () => {
  const long = 'x = [[1, 2], [3, 4]] '.repeat(9);
  assert.deepEqual(await types('layout', `<pre style="overflow-x:auto;width:300px">${long}</pre>`), []);
  assert.deepEqual(await types('layout', `<pre style="overflow:hidden;width:300px">${long}</pre>`), ['text-clipped', 'off-screen']);
  const log = (css) => `<p style="height:50px;overflow:hidden;white-space:pre;margin:0;${css}">${'one\ntwo\nthree\nfour\nfive\nsix'}</p>`;
  assert.deepEqual([...new Set(await types('layout', log('')))], ['text-clipped']);
  assert.deepEqual(await types('layout', log('display:flex;flex-direction:column;justify-content:end')), []);
});

test('sentences have a space between them', async () => {
  assert.deepEqual(await types('layout', '<p><span>Four answers.</span>Questions come back.</p>'), ['run-together']);
  assert.deepEqual(await types('layout', '<p><span>Four answers.</span> See <code>a.B</code>, learntinker.com or 1:2.</p><ul><li><p>One.</p><p>Two.</p></li></ul>'), []);
});

test('a thumb needs 44 px, and a button may reach past its box to get them', async () => {
  const button = (css) => `<style>button { height: 30px; border: 0; position: relative; ${css} }</style><div style="padding:40px"><button>Press</button></div>`;
  assert.deepEqual(await types('touch', button('')), ['small-target']);
  assert.deepEqual(await types('touch', `${button('')}<style>button::before { content: ''; position: absolute; inset: -7px 0; }</style>`), []);
  assert.deepEqual(await types('touch', button('height: 44px;')), []);
});

test('a label that clicks go through still has its own background', async () => {
  const label = (color) => `<div style="background:#111;padding:20px"><div style="pointer-events:none;background:#fff"><span style="color:${color}">Label</span></div></div>`;
  assert.deepEqual(await types('contrast', label('#111')), []);
  assert.deepEqual(await types('contrast', label('#eee')), ['low-contrast']);
});

test('a widget with nothing to see is empty', async () => {
  assert.equal(await measured('drawn', '<p>A caption</p><svg style="display:none" width="90" height="90"></svg>'), 0);
  assert.equal(await measured('drawn', '<svg width="90" height="90"></svg>'), 1);
});

test('"undefined" is something to pick from in a question, and a mistake in a widget', async () => {
  const layout = async (html) => (await (await show(html)).evaluate((el) => window.__qa.layout(el))).map((i) => i.type);
  assert.deepEqual(await layout('<astro-island><button type="button" class="option">undefined</button></astro-island>'), []);
  assert.deepEqual(await layout('<astro-island><p>The slope is undefined</p></astro-island>'), ['broken-value']);
});

test('a picture does not change what is measured after it', async () => {
  const root = await show(`<style>@media (pointer: coarse) { button { min-height: 44px } }</style><button type="button" style="font-size:12px">Small</button><div style="height:2000px"></div>`);
  await picture(root, join(tmpdir(), `tinker-qa-${process.pid}.png`));
  rmSync(join(tmpdir(), `tinker-qa-${process.pid}.png`));
  assert.equal(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), true);
  assert.deepEqual(await root.evaluate((el) => window.__qa.touch(el)), []);
});

test('what only one browser paints is found', async () => {
  const safari = await launch('webkit');
  const judge = await browser.newPage();
  const painted = async (inside, options = '') => {
    const html = `<body style="margin:0"><div data-qa-root data-ready style="width:400px"><svg width="400" height="100"><circle cx="40" cy="60" r="20" fill="#e80" opacity="0.4"/>${inside}</svg><p>x</p>${options}</div>`;
    return (await compareIn([browser, safari], judge, `data:text/html,${encodeURIComponent(html)}`)).issues.map((i) => i.detail);
  };
  const line = (d) => `<path d="${d}" fill="none" stroke="#28f" stroke-width="3"/>`;
  assert.deepEqual(await painted(line('M0 50 L390 50')), []);
  // Safari gives up on a curve with a point this far away.
  assert.match((await painted(line('M0 50 L200 50 L390 2000000000'))).join(), /^only Chromium shows path M0 50 L200 50 L390 2000000000 \(\d+ px\)$/);
  // There aren't enough colors for a crowd, and the first circle must not vouch for the line.
  const crowd = Array.from({ length: 185 }, (_, i) => `<rect x="${10 + 4 * (i % 90)}" y="${4 + 4 * Math.floor(i / 90)}" width="3" height="3"/>`).join('');
  assert.match((await painted(crowd + line('M0 95 L200 95 L390 2000000000'))).join(), /^only Chromium shows path M0 95/);
  const stretched = (d) => `<svg width="400" height="100" viewBox="0 0 30 1" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="#28f" stroke-width="1" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
  assert.deepEqual(await painted(stretched('M1 0.3 L29 0.7')), []);
  // And it fills the whole chart with a line that has no length and round ends.
  assert.match((await painted(stretched('M5 0.5 L5 0.5'))).join(), /^Chromium paints [0-3]% of what Safari does of path M5 0.5 L5 0.5$/);
  const fraction = '<button type="button" aria-pressed="false">Divided by <span style="display:inline-block;width:1px">2 3</span></button><button type="button" aria-pressed="true">Plain</button>';
  assert.deepEqual(await painted('', fraction), []);
  await safari.close();
});

test('checking nothing is not a pass', async () => {
  await assert.rejects(runAll([], 1, () => {}), /nothing to check/);
  for (const workers of ['0', 'typo', '1.5']) await assert.rejects(runAll(['a'], workers, () => {}), /whole number/);
  const code = await new Promise((done) => execFile(process.execPath, [fileURLToPath(new URL('./lessons.mjs', import.meta.url)), '--workers', '0'], (e) => done(e?.code ?? 0)));
  assert.equal(code, 1);
});

test('machines that share a walk leave nothing out', () => {
  const all = [...Array(14).keys()];
  const walked = [1, 2, 3, 4].flatMap((n) => share(all, `${n}/4`));
  assert.deepEqual(walked.sort((a, b) => a - b), all);
  assert.deepEqual(share(all), all);
  for (const part of ['5/4', '0/4', '2', 'typo']) assert.throws(() => share(all, part), /--part has to look like/);
});
