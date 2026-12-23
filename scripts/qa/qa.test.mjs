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
import { collector, launch, onException, picture, runAll, share } from './run.mjs';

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
  assert.deepEqual(await worked(slider("out.textContent = this.value > 60 ? 'hot' : 'cold'")), []);
  // Wherever that number stands.
  const outside = '<label for="s">Rate</label><input id="s" type="range" oninput="n.textContent = this.value"><span id="n">50</span>';
  assert.deepEqual(await worked(outside), ['dead-control']);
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
  assert.equal(await measured('drawn', '<div data-quiet></div>'), 1);
});

test('"undefined" is something to pick from in a question, and a mistake in a widget', async () => {
  const layout = async (html) => (await (await show(html)).evaluate((el) => window.__qa.layout(el))).map((i) => i.type);
  assert.deepEqual(await layout('<astro-island><button type="button" class="option">undefined</button></astro-island>'), []);
  assert.deepEqual(await layout('<astro-island><p>The slope is undefined</p></astro-island>'), ['broken-value']);
  // Even next to a sentence that says it on purpose.
  assert.deepEqual(await layout('<div data-step><p>Zero over zero is NaN.</p><astro-island><p>NaN</p></astro-island></div>'), ['broken-value']);
  assert.deepEqual(await layout('<astro-island><pre>tanh(x) <i>// NaN past 45</i></pre></astro-island>'), []);
  assert.deepEqual(await layout('<div data-step><p>Zero over zero is NaN.</p><astro-island><p>5 − 0 and -0.5</p></astro-island></div>'), []);
  for (const zero of ['-0.00', '−0']) assert.deepEqual(await layout(`<astro-island><p>slope ${zero}</p></astro-island>`), ['broken-value']);
});

test('a control that shows only a formula needs a name for it', async () => {
  const formula = (name) => `<button type="button"><span class="katex"><span class="katex-mathml" style="position:absolute;clip-path:inset(50%)"><math ${name}><mi>x</mi><annotation>x</annotation></math></span><span class="katex-html" aria-hidden="true">x</span></span></button>`;
  assert.deepEqual(await types('names', formula('')), ['unlabeled']);
  assert.deepEqual(await types('names', formula('aria-label="x"')), []);
});

test('text on a gradient is judged by the color that hides it most, and an arrow on a menu is no gradient', async () => {
  const on = (css) => `<div style="${css};padding:20px"><span style="color:#bbb">Label</span></div>`;
  assert.deepEqual(await types('contrast', on('background:linear-gradient(#111, #fff)')), ['low-contrast']);
  assert.deepEqual(await types('contrast', on('background:linear-gradient(#111, #222)')), []);
  const arrow = 'background-image:linear-gradient(45deg, transparent 50%, currentColor 50%);background-size:6px 6px;background-repeat:no-repeat';
  assert.deepEqual(await types('contrast', on(`${arrow};background-color:#111`)), []);
  assert.deepEqual(await types('contrast', on(`${arrow};background-color:#fff`)), ['low-contrast']);
});

test('a picture does not change what is measured after it', async () => {
  const root = await show(`<style>@media (pointer: coarse) { button { min-height: 44px } }</style><button type="button" style="font-size:12px">Small</button><div style="height:2000px"></div>`);
  await picture(root, join(tmpdir(), `tinker-qa-${process.pid}.png`));
  rmSync(join(tmpdir(), `tinker-qa-${process.pid}.png`));
  assert.equal(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), true);
  assert.deepEqual(await root.evaluate((el) => window.__qa.touch(el)), []);
});

test('what only one browser paints is found', async (t) => {
  const safari = await launch('webkit');
  t.after(() => safari.close());
  const judge = await browser.newPage();
  const painted = async (inside, options = '') => {
    const html = `<body style="margin:0"><div data-qa-root data-ready style="width:400px"><svg width="400" height="100"><circle cx="40" cy="60" r="20" fill="#e80" opacity="0.4"/>${inside}</svg><p>x</p>${options}</div>`;
    return (await compareIn([browser, safari], judge, `data:text/html,${encodeURIComponent(html)}`)).issues.map((i) => i.detail);
  };
  const line = (y) => `<path d="M0 ${y} L390 ${y}" fill="none" stroke="#28f" stroke-width="3"/>`;
  /** What Safari alone does to the last line. */
  const inSafari = (style) => `<script>if (!navigator.userAgent.includes('Chrome')) [...document.querySelectorAll('path')].at(-1).style.cssText = '${style}'</script>`;
  const nothing = inSafari('stroke-dasharray: 0 9999');
  assert.deepEqual(await painted(line(50)), []);
  assert.match((await painted(line(50), nothing)).join(), /^only Chromium shows path M0 50 L390 50 \(\d+ px\)$/);
  // There aren't enough colors for a crowd, and the first circle must not vouch for the line.
  const crowd = Array.from({ length: 185 }, (_, i) => `<rect x="${10 + 4 * (i % 90)}" y="${4 + 4 * Math.floor(i / 90)}" width="3" height="3"/>`).join('');
  assert.match((await painted(crowd + line(95), nothing)).join(), /^only Chromium shows path M0 95/);
  assert.match((await painted(line(50), inSafari('stroke-width: 80px'))).join(), /^Chromium paints [0-9]% of what Safari does of path M0 50 L390 50$/);
  const fraction = '<button type="button" aria-pressed="false">Divided by <span style="display:inline-block;width:1px">2 3</span></button><button type="button" aria-pressed="true">Plain</button>';
  assert.deepEqual(await painted('', fraction), []);
});

test('a layout that needs one more frame is fine, and one that never settles is not', async (t) => {
  for (const engine of ['chromium', 'webkit']) {
    const other = await launch(engine);
    t.after(() => other.close());
    for (const [often, wanted] of [[3, []], [60, ['<div> changes its own size over and over']]]) {
      const page = await other.newPage();
      const found = [];
      await onException(page, (what) => found.push(what));
      await page.goto('data:text/html,<div style="width:200px;height:50px"></div>');
      await page.evaluate(async (times) => {
        const box = document.querySelector('div');
        let n = 0;
        await new Promise((done) => new ResizeObserver(() => (n++ < times ? (box.style.height = `${50 + (n % 2)}px`) : done())).observe(box));
      }, often);
      await page.evaluate(() => void setTimeout(() => { throw new Error('really broken'); }));
      await page.waitForTimeout(200);
      assert.deepEqual(found, [...wanted, 'really broken'], engine);
    }
  }
});

test('checking nothing is not a pass', async () => {
  await assert.rejects(runAll([], 1, () => {}), /nothing to check/);
  for (const workers of ['0', 'typo', '1.5']) await assert.rejects(runAll(['a'], workers, () => {}), /whole number/);
  const [code, said] = await new Promise((done) => execFile(process.execPath, [fileURLToPath(new URL('./lessons.mjs', import.meta.url)), '--workers', '0'], (e, _, stderr) => done([e?.code ?? 0, stderr])));
  assert.equal(code, 1);
  assert.match(said, /whole number/);
});

test('machines that share a walk leave nothing out', () => {
  const all = [...Array(14).keys()];
  const walked = [1, 2, 3, 4].flatMap((n) => share(all, `${n}/4`));
  assert.deepEqual(walked.sort((a, b) => a - b), all);
  assert.deepEqual(share(all), all);
  for (const part of ['5/4', '0/4', '2', 'typo']) assert.throws(() => share(all, part), /--part has to look like/);
});
