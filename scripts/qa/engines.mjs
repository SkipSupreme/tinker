#!/usr/bin/env node
// Opens every widget in Chromium and in WebKit, which is Safari's engine, and
// lists what only one of them paints. widgets.mjs measures where things are, and
// something can be in the right place without being there. Safari leaves out a
// whole curve when one of its points is far enough away, for example.
//
// Every shape gets a color of its own, so one picture tells which of them can be
// seen. There are 186 colors, and a widget with more shapes gets more pictures.
// It is looked at as it opens, with each slider at its lowest, at 0 and at its
// highest, and with each option picked.
//
// Start the bench first with `pnpm bench`.
//   node scripts/qa/engines.mjs [--only A,B] [--lessons slug,slug] [--workers 1] [--shots DIR] [--part 2/6]
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { ROOT, targets, urlFor } from './on-bench.mjs';
import { launch, runAll, share } from './run.mjs';

/** With fewer pixels than this there is no telling. A shape can be nearly hidden behind another one. */
const ENOUGH = { word: 8, shape: 24 };
const OPTIONS_AT_MOST = 12;
/** A heatmap has thousands of shapes, all alike. */
const PICTURES_AT_MOST = 4;
/** Steps of 51 in red, green and blue. Words are black, so nothing dark or gray. */
const PALETTE = Array.from({ length: 216 }, (_, n) => [n % 6, Math.floor(n / 6) % 6, Math.floor(n / 36)].map((step) => step * 51)).filter((c) => Math.max(...c) > 150 && new Set(c).size > 1);

/**
 * Runs in the page. Gives as many shapes as there are colors one of their own, from
 * the `first` one on, hides the rest, and says what each of them is. The words are
 * black, and only in the first picture.
 */
function dressUp(root, [palette, first]) {
  const css = [
    'html, body { background: #fff !important; }',
    '[data-qa-root] *, [data-qa-root] *::before, [data-qa-root] *::after { background: none !important; color: #000 !important; -webkit-text-fill-color: #000 !important; -webkit-font-smoothing: none !important; border-color: transparent !important; box-shadow: none !important; text-shadow: none !important; outline: 0 !important; filter: none !important; mix-blend-mode: normal !important; opacity: 1 !important; transition: none !important; animation: none !important; }',
    '[data-qa-root] text { fill: #000 !important; stroke: none !important; }',
    '[data-qa-root] :is(input, textarea, select, canvas) { visibility: hidden !important; }',
  ];
  const isSeen = (el) => {
    if (!el.getClientRects().length || getComputedStyle(el).visibility !== 'visible') return false;
    let opacity = 1;
    for (let up = el; up && up !== root.parentElement; up = up.parentElement) opacity *= Number(getComputedStyle(up).opacity);
    return opacity > 0.05;
  };
  const inks = (color, opacity) => color !== 'none' && !/, 0\)$|\/ 0\)$/.test(color) && Number(opacity) > 0;
  const found = [];
  const hidden = [];
  let shapes = 0;
  for (const el of root.querySelectorAll('svg :is(path, line, circle, ellipse, rect, polygon, polyline)')) {
    if (el.closest('.katex, defs, clipPath, mask, pattern, marker, symbol')) continue;
    const s = getComputedStyle(el);
    const paints = [el.tagName !== 'line' && inks(s.fill, s.fillOpacity) && 'fill', parseFloat(s.strokeWidth) > 0 && inks(s.stroke, s.strokeOpacity) && 'stroke'].filter(Boolean);
    if (!paints.length || !isSeen(el)) {
      hidden.push(el);
      continue;
    }
    if (shapes < first || shapes >= first + palette.length) {
      hidden.push(el);
      shapes += 1;
      continue;
    }
    const color = palette[shapes - first];
    el.dataset.qaShape = shapes;
    // In a stretched chart Chromium blurs a thin line whatever crispEdges says, and then its color is not in the picture.
    const isBlurred = s.vectorEffect === 'non-scaling-stroke' && parseFloat(s.strokeWidth) < 3;
    css.push(`[data-qa-shape="${shapes}"] { ${paints.map((p) => `${p}: rgb(${color}) !important; ${p}-opacity: 1 !important;`).join(' ')} shape-rendering: crispEdges !important; ${isBlurred ? 'stroke-width: 3px !important;' : ''} }`);
    shapes += 1;
    const at = el.getAttribute('d') ?? el.getAttribute('points') ?? ['x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'x', 'y', 'width', 'height'].filter((a) => el.hasAttribute(a)).map((a) => `${a}=${el.getAttribute(a).slice(0, 7)}`).join(' ');
    found.push({ name: `${el.tagName} ${at.slice(0, 70)}`, color });
  }
  const home = root.getBoundingClientRect();
  const words = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (words.nextNode()) {
    const node = words.currentNode;
    if (!node.data.trim() || node.parentElement.closest('style, script, .katex-mathml, .sr-only, select, textarea')) continue;
    if (first > 0 || !isSeen(node.parentElement)) {
      hidden.push(node.parentElement);
      continue;
    }
    const range = document.createRange();
    range.selectNodeContents(node);
    const { left, top, width, height } = range.getBoundingClientRect();
    found.push({ name: `the words "${node.data.trim().replace(/\s+/g, ' ').slice(0, 40)}"`, box: [left - home.left, top - home.top, width, height] });
  }
  hidden.forEach((el) => (el.dataset.qaHidden = ''));
  css.push('[data-qa-hidden] { visibility: hidden !important; }');
  document.head.append(Object.assign(document.createElement('style'), { id: 'qa-dress', textContent: css.join('\n') }));
  return { found, shapes };
}
function undress(root) {
  document.getElementById('qa-dress')?.remove();
  root.querySelectorAll('[data-qa-shape], [data-qa-hidden]').forEach((el) => (delete el.dataset.qaShape, delete el.dataset.qaHidden));
}

/** Runs in a blank page. How many pixels of the picture each shape and each word got. */
async function measure([png, found]) {
  const image = new Image();
  image.src = `data:image/png;base64,${png}`;
  await image.decode();
  const c = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
  c.drawImage(image, 0, 0);
  const { data } = c.getImageData(0, 0, image.width, image.height);
  const key = (r, g, b) => (r / 51) * 36 + (g / 51) * 6 + b / 51;
  const counts = new Uint32Array(216);
  const step = Uint8Array.from({ length: 256 }, (_, v) => (Math.abs(Math.round(v / 51) * 51 - v) < 13 ? Math.round(v / 51) : 255));
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [step[data[i]], step[data[i + 1]], step[data[i + 2]]];
    if (r < 6 && g < 6 && b < 6) counts[r * 36 + g * 6 + b] += 1;
  }
  return found.map(({ color, box }) => {
    if (color) return counts[key(...color)];
    const [x, y, w, h] = box.map(Math.round);
    let ink = 0;
    for (let row = Math.max(0, y); row < Math.min(image.height, y + h); row++)
      for (let col = Math.max(0, x); col < Math.min(image.width, x + w); col++) {
        const i = 4 * (row * image.width + col);
        if (data[i] + data[i + 1] + data[i + 2] < 90) ink++;
      }
    return ink;
  });
}

/** What one engine paints of one widget, state by state. */
async function look(browser, judge, target) {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 }, reducedMotion: 'reduce' });
  // The same dice in both, or every widget that rolls them would differ.
  await context.addInitScript(() => {
    let seed = 7;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  });
  const page = await context.newPage();
  const states = [];
  try {
    await page.goto(target.startsWith('data:') ? target : urlFor(target), { waitUntil: 'load', timeout: 60_000 });
    await page.waitForSelector(`${ROOT}[data-ready]`, { timeout: 30_000 });
    await page.evaluate(() => document.fonts.ready);
    // Some of them load a model first.
    await page.waitForLoadState('networkidle');
    const root = page.locator(ROOT).first();
    const take = async (name) => {
      await page.waitForTimeout(150);
      const plain = args.shots && (await root.screenshot());
      const all = [];
      let left = 0;
      for (let first = 0; first === 0 || (left > 0 && first < PICTURES_AT_MOST * PALETTE.length); first += PALETTE.length) {
        const { found, shapes } = await root.evaluate(dressUp, [PALETTE, first]);
        const png = (await root.screenshot()).toString('base64');
        await root.evaluate(undress);
        const pixels = await judge.evaluate(measure, [png, found]);
        found.forEach(({ name: what, box }, i) => all.push({ name: what, pixels: pixels[i], isWord: !!box }));
        left = shapes - first - PALETTE.length;
      }
      states.push({ name, all, plain, left: Math.max(0, left) });
    };
    await take('as it opens');
    const sliders = root.locator('input[type=range]:enabled:visible');
    for (let i = 0; i < (await sliders.count()); i++) {
      const slider = sliders.nth(i);
      const [low, high, start] = await slider.evaluate((n) => [Number(n.min || 0), Number(n.max || 100), n.value]);
      const move = (to) => slider.evaluate((n, v) => ((n.value = v), n.dispatchEvent(new Event('input', { bubbles: true })), n.dispatchEvent(new Event('change', { bubbles: true }))), String(to));
      for (const to of new Set([low, 0, high].filter((v) => v >= low && v <= high))) {
        await move(to);
        await take(`slider ${i + 1} at ${to}`);
      }
      await move(start);
    }
    const options = root.locator('button:is([aria-pressed], [aria-checked]):enabled:visible');
    for (let i = 0; i < Math.min(OPTIONS_AT_MOST, await options.count()); i++) {
      const option = options.nth(i);
      if (await option.evaluate((el) => (el.ariaPressed ?? el.ariaChecked) === 'true')) continue;
      // innerText depends on where lines break inside a formula, which is not the same in both.
      const label = await option.evaluate((el) => {
        const plain = el.cloneNode(true);
        plain.querySelectorAll('.katex-mathml').forEach((math) => math.remove());
        return plain.textContent.trim().replace(/\s+/g, ' ').slice(0, 30) || el.getAttribute('aria-label');
      });
      await option.click({ timeout: 6000 });
      await take(`"${label}" picked`);
    }
  } catch (e) {
    states.push({ name: 'stopped', failed: String(e.message).split('\n')[0] });
  } finally {
    await context.close();
  }
  return states;
}

/** What the two pictures of one state disagree about. */
export function differences(chromium, webkit) {
  if (chromium.failed || webkit.failed) return [chromium.failed && `Chromium stopped: ${chromium.failed}`, webkit.failed && `Safari stopped: ${webkit.failed}`].filter(Boolean);
  if (chromium.all.length !== webkit.all.length) return [`Chromium has ${chromium.all.length} shapes and words, Safari has ${webkit.all.length}`];
  return chromium.all.flatMap(({ name, pixels, isWord }, i) => {
    const other = webkit.all[i].pixels;
    const [less, more] = [Math.min(pixels, other), Math.max(pixels, other)];
    if (more < ENOUGH[isWord ? 'word' : 'shape']) return [];
    if (less === 0) return [`only ${pixels ? 'Chromium' : 'Safari'} shows ${name} (${more} px)`];
    // One rounds a line of 1.5 px down and the other rounds it up, so half of it can be missing without anything being wrong.
    return !isWord && less < more * 0.4 && more - less > 60 ? [`${pixels > other ? 'Safari paints' : 'Chromium paints'} ${Math.round((100 * less) / more)}% of what ${pixels > other ? 'Chromium' : 'Safari'} does of ${name}`] : [];
  });
}

/** Compares one page, given as a bench target or as an address. */
export async function compareIn(engines, judge, target) {
  const [a, b] = await Promise.all(engines.map((engine) => look(engine, judge, target)));
  const issues = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (!a[i] || !b[i] || a[i].name !== b[i].name) {
      issues.push({ where: (a[i] ?? b[i]).name, detail: a[i]?.failed ?? b[i]?.failed ?? 'the two went different ways from here' });
      break;
    }
    const found = differences(a[i], b[i]);
    found.forEach((detail) => issues.push({ where: a[i].name, detail }));
    if (found.length && args.shots && a[i].plain && b[i].plain) {
      const file = `${target}-${a[i].name}`.replace(/[^\w.-]+/g, '-').slice(0, 120);
      await judge.setContent(`<body style="margin:0;padding:8px;background:#888;display:flex;gap:10px;align-items:flex-start">${[a[i], b[i]].map((s) => `<img style="width:700px" src="data:image/png;base64,${s.plain.toString('base64')}">`).join('')}`);
      await judge.screenshot({ path: `${args.shots}/${file}.png`, fullPage: true });
    }
  }
  return { name: target, states: a.length, issues, left: Math.max(0, ...a.map((state) => state.left ?? 0)) };
}

let args = {};
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const str = { type: 'string' };
  args = parseArgs({ options: { only: { ...str, multiple: true }, lessons: str, workers: str, shots: str, part: str } }).values;
  if (args.shots) mkdirSync(args.shots, { recursive: true });
  const started = Date.now();
  const engines = await Promise.all([launch('chromium'), launch('webkit')]);
  const judges = [];
  const results = await runAll(share(targets(args), args.part), args.workers ?? 1, async (target) => {
    const judge = judges.pop() ?? (await engines[0].newPage({ viewport: { width: 1430, height: 600 } }));
    const result = await compareIn(engines, judge, target);
    judges.push(judge);
    if (result.issues.length) console.log(`\n${result.name}\n${result.issues.map((i) => `  [${i.where}] ${i.detail}`).join('\n')}`);
    return result;
  });
  await Promise.all(engines.map((e) => e.close()));
  const bad = results.filter((r) => r.issues.length).length;
  const states = results.reduce((sum, r) => sum + r.states, 0);
  for (const { name, left } of results) if (left) console.log(`${name}: ${left} shapes too many, not looked at`);
  console.log(`\n${results.length - bad} of ${results.length} the same in both, ${states} states, ${Math.round((Date.now() - started) / 1000)}s`);
  process.exitCode = bad ? 1 : 0;
}
