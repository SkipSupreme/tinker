// Works every control inside `root` and reports what broke. Shared by the
// widget bench (widgets.mjs) and real lesson pages (lessons.mjs).
const DRAG_PX = 26;
export const tick = (page, ms = 45) => page.waitForTimeout(ms);

/** Opens whatever is folded away, so that the controls in there get checked too. */
async function unfold(page, root, add) {
  const closed = root.locator('details:not([open]) > summary:visible');
  for (let left = await closed.count(); left > 0; left = await closed.count()) {
    const label = (await closed.first().innerText()).trim().slice(0, 40);
    await closed.first().click({ timeout: 6000 }).catch(() => {});
    await tick(page);
    if (await closed.count() >= left) return add('folds', [{ type: 'dead-control', detail: `"${label}" does not open` }]);
  }
}

/** Moves every slider to both ends and the middle, and measures the page each time. */
export async function slide(page, root, add) {
  const ranges = root.locator('input[type=range]:visible');
  for (let i = 0; i < await ranges.count(); i++) {
    if (await ranges.nth(i).isDisabled()) continue;
    const start = await ranges.nth(i).inputValue();
    for (const at of ['min', 'max', 'mid', 'start']) {
      await set(ranges.nth(i), at, start);
      await tick(page);
      if (at !== 'start') add(`slider ${i + 1} at ${at}`, await root.evaluate((el) => window.__qa.layout(el)));
    }
  }
}
const set = (range, at, start) =>
  range.evaluate((n, [at, start]) => {
    const [lo, hi] = [Number(n.min || 0), Number(n.max || 100)];
    n.value = at === 'min' ? lo : at === 'max' ? hi : at === 'mid' ? (lo + hi) / 2 : start;
    n.dispatchEvent(new Event('input', { bubbles: true }));
    n.dispatchEvent(new Event('change', { bubbles: true }));
  }, [at, start]).catch(() => {});

/** Whether anything differs between two looks around a slider or a dropdown, other than the number it stands at. */
const differ = (a, b) =>
  a.rest !== b.rest || a.words.length !== b.words.length || a.words.some(({ says, isOwn }, i) => says !== b.words[i].says && !(isOwn && b.words[i].isOwn));

/** Calls `add(where, issues)` for everything it finds. */
export async function exercise(page, root, add, { themes = true } = {}) {
  const ask = (fn) => root.evaluate((el, f) => window.__qa[f](el), fn);
  await unfold(page, root, add);
  let where = 'sliders';
  const ranges = root.locator('input[type=range]:visible');
  for (let i = 0; i < await ranges.count(); i++) {
    const el = ranges.nth(i);
    const label = await el.evaluate((n) => (n.getAttribute('aria-label') ?? n.labels?.[0]?.innerText ?? n.id ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)).catch(() => '');
    const start = await el.inputValue().catch(() => null);
    if (start === null || await el.isDisabled()) continue;
    const slider = await el.elementHandle();
    const look = () => root.evaluate((r, n) => window.__qa.around(r, n), slider);
    const before = await look();
    let changed = false;
    for (const at of ['min', 'max', 'mid', 'start']) {
      await set(el, at, start);
      await tick(page);
      if (at !== 'start') { changed ||= differ(before, await look()); add(`slider "${label}" at ${at}`, at === 'mid' ? await ask('values') : await ask('layout')); }
    }
    if (!changed) add('sliders', [{ type: 'dead-control', detail: `slider "${label}" changes nothing but its own number` }]);
  }

  where = 'points';
  const points = root.locator('.mafs-movable-point');
  for (let i = 0; i < Math.min(await points.count(), 8); i++) {
    const p = points.nth(i);
    const center = () => p.evaluate((n) => { const b = n.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
    await p.scrollIntoViewIfNeeded().catch(() => {});
    const name = await p.getAttribute('aria-label').catch(() => '');
    // Across, then up. A free handle keeps up with both. One that is tied to a
    // curve can't, so it only has to keep up one way or end nearer the cursor.
    const off = { across: Infinity, up: Infinity };
    let moved = false, tied = false, nearer = false;
    /** How far it goes when pulled this far, across and up. */
    const pull = async (dx, dy) => {
      const from = await center();
      await page.mouse.move(...from); await page.mouse.down();
      await page.mouse.move(from[0] + dx / 2, from[1] + dy / 2); await page.mouse.move(from[0] + dx, from[1] + dy);
      await tick(page);
      const to = await center().catch(() => from);
      await page.mouse.up();
      return [to[0] - from[0], to[1] - from[1]];
    };
    for (const [dx, dy] of [[DRAG_PX, 0], [-DRAG_PX, 0], [0, -DRAG_PX], [0, DRAG_PX]]) {
      const trip = await pull(dx, dy).catch(() => null);
      if (!trip) break;
      const [mx, my] = trip;
      const [went, aside, way] = dx ? [mx, my, 'across'] : [my, mx, 'up'];
      moved ||= Math.hypot(mx, my) > 2;
      tied ||= Math.abs(aside) > 2;
      nearer ||= Math.hypot(mx - dx, my - dy) < DRAG_PX - 2;
      if (Math.abs(went) > 1) off[way] = Math.min(off[way], Math.abs(went - (dx || dy)));
    }
    const drifts = Object.values(off).filter(Number.isFinite);
    let drift = tied ? (nearer ? 0 : Math.min(...drifts)) : Math.max(...drifts);
    // Drift grows with the distance. A handle that snaps to a coarse grid is never off by more than half a step.
    if (drift > 8 && drift < DRAG_PX && !tied) {
      const far = 3 * DRAG_PX;
      const misses = [];
      for (const way of [-1, 1]) misses.push(Math.abs((off.across === drift ? (await pull(way * far, 0))[0] : (await pull(0, way * far))[1]) - way * far));
      if (Math.min(...misses) <= 1.5 * drift) drift = 0;
    }
    if (!moved) add('points', [{ type: 'dead-control', detail: `point "${name}" does not move when dragged` }]);
    else if (drift > 8) add('points', [{ type: 'drag-drift', detail: `point "${name}" lands ${Math.round(drift)}px from the cursor` }]);
    // Measured inside the chart, because focusing it can scroll the page.
    const spot = () => p.evaluate((n) => { const [b, c] = [n.getBoundingClientRect(), n.ownerSVGElement.getBoundingClientRect()]; return [b.left - c.left, b.top - c.top]; });
    if (await p.isVisible().catch(() => false)) {
      await p.focus().catch(() => {});
      const focused = await p.evaluate((n) => n.contains(document.activeElement));
      let went = false;
      // It can be at the end of its track, so every direction gets a try.
      for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown']) {
        const from = await spot();
        await page.keyboard.press(key);
        await tick(page, 25);
        const to = await spot().catch(() => from);
        went ||= Math.hypot(to[0] - from[0], to[1] - from[1]) > 0.3;
      }
      if (!focused || !went) add('points', [{ type: 'keyboard-dead', detail: `point "${name}" ${focused ? 'ignores arrow keys' : "can't get the focus"}` }]);
    }
  }
  add('after dragging', await ask('layout'));

  where = 'custom sliders';
  const custom = root.locator('[role=slider]:not(input):not(.mafs-movable-point):visible');
  for (let i = 0; i < Math.min(await custom.count(), 6); i++) {
    const el = custom.nth(i);
    const label = await el.getAttribute('aria-label').catch(() => '');
    await el.focus({ timeout: 6000 }).catch(() => {});
    const before = await ask('fingerprint');
    let changed = false;
    for (const k of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown']) { await page.keyboard.press(k); await tick(page, 25); changed ||= (await ask('fingerprint')) !== before; }
    if (!changed) add(where, [{ type: 'keyboard-dead', detail: `slider "${label}" ignores arrow keys` }]);
  }

  where = 'selects';
  const selects = root.locator('select:visible');
  for (let i = 0; i < await selects.count(); i++) {
    const values = await selects.nth(i).locator('option').evaluateAll((o) => o.filter((x) => !x.disabled).map((x) => x.value));
    const select = await selects.nth(i).elementHandle();
    const look = () => root.evaluate((r, n) => window.__qa.around(r, n), select);
    const changesSomething = async () => {
      const before = await look();
      let changed = false;
      for (const v of values.slice(0, 8)) { await selects.nth(i).selectOption(v, { timeout: 6000 }).catch(() => {}); await tick(page); changed ||= differ(before, await look()); add(`select = ${v}`, await ask('values')); }
      return changed;
    };
    // A rule for a machine shows once something has gone through the machine.
    const runThrough = async () => { for (const slider of await root.locator('input[type=range]:visible').all()) await slider.press('End', { timeout: 6000 }).catch(() => {}); await tick(page); };
    if (values.length > 1 && !(await changesSomething()) && !(await runThrough(), await changesSomething())) add(where, [{ type: 'dead-control', detail: `select #${i + 1} changes nothing` }]);
  }

  where = 'buttons';
  const buttons = root.locator('button:visible');
  const total = Math.min(await buttons.count(), 28);
  for (let i = 0; i < total; i++) {
    const b = buttons.nth(i);
    if (!(await b.isVisible().catch(() => false)) || await b.isDisabled().catch(() => true)) continue;
    const info = await b.evaluate((n) => ({ label: (n.innerText || n.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40), on: n.matches('[aria-pressed=true],[aria-selected=true],[aria-checked=true],.active,.selected,.on') }));
    const before = await ask('fingerprint');
    // Twice, because on a busy machine the first can run out of time.
    await b.click({ timeout: 900 }).catch(() => b.click({ timeout: 6000 })).catch(() => add(where, [{ type: 'blocked-button', detail: `"${info.label}" cannot be clicked, something covers it` }]));
    await tick(page, 70);
    if (!info.on && !/reset|clear|re-?run/i.test(info.label) && (await ask('fingerprint')) === before) { await tick(page, 260); if ((await ask('fingerprint')) === before) add(where, [{ type: 'dead-control', detail: `button "${info.label}" changes nothing` }]); }
    add(`button "${info.label}"`, await ask('values'));
  }
  add('after buttons', await ask('layout'));

  if (!themes) return;
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    await tick(page, 60);
    add(`${theme} theme`, await ask('contrast'));
  }
}
