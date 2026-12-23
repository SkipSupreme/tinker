import type { LessonRecord } from '../../src/lib/lesson-record';
import { expect, test, type Page } from './site';

/** scripts/qa walks every lesson from start to end. This is what happens off that path. */

const LESSON = '/lessons/quantities-live-on-a-line/';
/** The last one of a module of five. */
const [MODULE_END, REST] = ['variables-expressions-equations', ['quantities-live-on-a-line', 'there-are-only-two-operations', 'a-fraction-is-one-number', 'expressions-are-trees']];
const step = (page: Page, n: number) => page.locator('[data-step]').nth(n - 1);
const next = (page: Page, n: number) => step(page, n).locator('[data-continue]').click();
const counter = (page: Page) => page.locator('[data-step-counter]');
/** The lesson's script has run. Until then the page only looks ready. */
const started = (page: Page) => expect(step(page, 1)).toHaveAttribute('data-state', /./);
const openList = (page: Page) => page.locator('[data-steps] summary').click();
async function everyStep(page: Page): Promise<void> {
  await openList(page);
  await page.getByRole('button', { name: 'Show every step' }).click();
  await page.keyboard.press('Escape');
}
/** The files these come in. */
const [PLAYER, WIDGET] = [/\/Lesson\.astro[._?].*script/, /\/LnPlacementGrad\.(svelte|[^/]*\.js)/];

/** Nobody is signed in, and the server says so. */
test.beforeEach(({ context }) => context.route('**/api/auth/get-session', (route) => route.fulfill({ json: null })));

/** Writes down that this browser has finished some lessons, as the site does. */
const finish = (page: Page, slugs: string[], record: Partial<LessonRecord> = {}) =>
  page.evaluate(
    ([all, over]) => {
      for (const slug of all) {
        const data = { firstSeen: 1, lastSeen: 2, finished: 2, restarts: 0, steps: [], ...over };
        localStorage.setItem(`tinker:work:nobody:lesson:${slug}`, JSON.stringify({ data, sent: false }));
      }
    },
    [slugs, record] as const,
  );
/** Everything in the open lesson is done but the first step. */
async function doAllButTheFirst(page: Page, slug: string): Promise<void> {
  await started(page);
  const steps = await page.locator('[data-step]').evaluateAll((all) => all.slice(1).map((s) => (s as HTMLElement).dataset.stepId?.split('#')[1] ?? s.querySelector('.step-title')!.textContent!.trim()));
  await finish(page, [slug], { finished: null, steps });
  await page.reload();
}

test('a lesson with every step showing still waits for the ones that were skipped', async ({ page }) => {
  await page.goto(LESSON);
  const last = await page.locator('[data-step]').count();
  await everyStep(page);
  await next(page, last);
  await expect(counter(page)).toHaveText(`Step 1 of ${last}`);
  await expect(page.locator('[data-finish]')).toBeHidden();

  await page.reload();
  await expect(step(page, 1)).toHaveAttribute('data-state', 'open');
  await expect(step(page, last)).toHaveAttribute('data-state', 'done');
  // The question in step 2 was never answered, so it can't look as if it was.
  await expect(step(page, 2)).toHaveAttribute('data-state', 'later');
  await expect(step(page, 2).locator('[data-input]')).toHaveValue('');
});

test('two tabs on the same lesson keep up with each other', async ({ page, context }) => {
  const other = await context.newPage();
  await page.goto(LESSON);
  await other.goto(LESSON);
  await next(page, 1);
  await step(page, 2).locator('[data-input]').fill('-4');
  await step(page, 2).locator('[data-check-button]').click();
  await step(page, 2).locator('[data-onward]').click();
  await expect(counter(other)).toContainText('Step 3 of');
  await next(other, 3);
  await expect(counter(page)).toContainText('Step 4 of');
});

test('starting over clears the lesson for good, and what was typed in it', async ({ page }) => {
  await page.goto(LESSON);
  await next(page, 1);
  await step(page, 2).locator('[data-input]').fill('12');
  await page.getByRole('button', { name: 'Start this lesson over' }).click();
  await page.getByRole('button', { name: 'Press again to clear your answers' }).click();
  await expect(counter(page)).toContainText('Step 1 of');
  await page.reload();
  await expect(counter(page)).toContainText('Step 1 of');
  await next(page, 1);
  await expect(step(page, 2).locator('[data-input]')).toHaveValue('');
});

test('the list in the bar leads to any step, and marks the ones that are done', async ({ page }) => {
  await page.goto(LESSON);
  await next(page, 1);
  await openList(page);
  const entry = (n: number) => page.locator('[data-steps] li').nth(n - 1);
  await expect(entry(1).getByRole('link')).toHaveAccessibleName(/, done$/);
  await expect(entry(2).getByRole('link')).toHaveAttribute('aria-current', 'step');
  // One they haven't reached yet.
  await entry(5).getByRole('link').click();
  await expect(step(page, 5)).toBeInViewport();
  await expect(step(page, 5)).toBeFocused();
  await expect(page.locator('[data-steps] ol')).toBeHidden();
  await expect(counter(page)).toContainText('Step 2 of');
  await page.goBack();
  await openList(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-steps] summary')).toBeFocused();
});

test('an address with a step in it opens that step', async ({ page }) => {
  await page.goto(LESSON);
  const id = await step(page, 4).getAttribute('id');
  await page.goto('/lessons/');
  await page.goto(`${LESSON}#${id}`);
  await expect(step(page, 4)).toBeInViewport();
  await expect(step(page, 4)).toBeFocused();
  await expect(counter(page)).toContainText('Step 1 of');
});

test('Continue on the course page leads to the step they were on', async ({ page }) => {
  await page.goto(LESSON);
  await next(page, 1);
  await expect(counter(page)).toContainText('Step 2 of');
  await page.goto('/lessons/');
  await page.locator('[data-start-go]').click();
  await expect(step(page, 2)).toBeFocused();
  await expect(step(page, 2)).toBeInViewport();
  // Or a reload would jump there again.
  expect(new URL(page.url()).hash).toBe('');
});

test('a lesson works with Enter and the number keys', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone has no keys');
  await page.goto(LESSON);
  await expect(step(page, 1).getByText('or press Enter')).toBeVisible();
  await started(page);
  // Enter only presses a button that they can see.
  await step(page, 1).locator('[data-continue]').scrollIntoViewIfNeeded();
  await page.keyboard.press('Enter');
  await expect(counter(page)).toContainText('Step 2 of');
  // The second press of two was meant for the step before.
  await page.keyboard.press('Enter');
  const box = step(page, 2).locator('[data-input]');
  await expect(box).not.toBeFocused();
  await page.waitForTimeout(450);
  await page.keyboard.type('-4');
  await expect(box).toHaveValue('-4');
  await page.keyboard.press('Enter');
  await expect(step(page, 2).locator('[data-onward]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(counter(page)).toContainText('Step 3 of');
});

test('the box calculates where an answer has to be rounded, and only there', async ({ page }) => {
  await page.goto('/lessons/press-start/');
  await everyStep(page);
  const rounded = page.locator('[id="loss-as-equal-choices"]');
  await rounded.locator('[data-input]').fill('exp(1.79)');
  await rounded.locator('[data-check-button]').click();
  await expect(rounded.locator('[data-feedback]')).toHaveText('Right. It comes to 5.989.');
  await page.goto(LESSON);
  await next(page, 1);
  await step(page, 2).locator('[data-input]').fill('-2 - 2');
  await step(page, 2).locator('[data-check-button]').click();
  await expect(step(page, 2).locator('[data-feedback]')).toHaveText("That's a calculation. What does it come to?");
});

test('an answered question says what is wrong with the others, and can be tried again without a trace', async ({ page }) => {
  await page.goto('/lessons/drawing-samples/');
  await everyStep(page);
  const question = page.locator('[data-choice][data-single="true"]').first();
  const record = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => /:(lesson|answer):/.test(k)).sort()));
  const check = question.locator('[data-check-button]');
  await question.locator('[data-correct="true"]').click();
  await check.click();
  const wrong = await question.locator('[data-correct="false"]').count();
  await question.getByRole('button', { name: /^Why not the other/ }).click();
  await expect(question.locator('.option-note')).toHaveCount(wrong);
  await question.getByRole('button', { name: 'Hide the notes' }).click();
  await expect(question.locator('.option-note')).toHaveCount(0);
  await question.locator('[data-onward]').click();
  await expect(question).toHaveAttribute('data-state', 'done');

  const before = await record();
  await question.getByRole('button', { name: 'Try it again' }).click();
  await expect(question.locator('[data-correct="true"]')).not.toBeChecked();
  await question.locator('[data-correct="false"]').first().click();
  await check.click();
  await expect(question.locator('[data-feedback]')).not.toBeEmpty();
  await question.locator('[data-correct="true"]').click();
  await check.click();
  await expect(question.locator('[data-feedback]')).toHaveText('Right.');
  await expect(question.locator('[data-onward]')).toBeHidden();
  await expect(question.getByRole('button', { name: 'Try it again' })).toBeFocused();
  expect(await record()).toBe(before);
});

test('a screen reader hears which options were right, and nobody else sees it', async ({ page }) => {
  await page.goto(LESSON);
  await everyStep(page);
  const question = page.locator('[data-step][data-choice]').first();
  for (const right of await question.locator('[data-correct="true"]').all()) await right.click();
  await question.locator('[data-check-button]').click();
  const option = question.locator('[data-correct="true"]').first();
  await expect(option).toHaveAccessibleName(/Right\.$/);
  const verdict = await option.locator('[data-verdict]').boundingBox();
  expect(verdict!.width).toBeLessThanOrEqual(1);
});

test('giving up on a question says which options were right, in words', async ({ page }) => {
  await page.goto(LESSON);
  await everyStep(page);
  const question = page.locator('[data-step][data-choice]').first();
  // The first one, both, and the second one. The same again wouldn't count.
  for (const i of [0, 1, 0]) {
    await question.locator('[data-correct="false"]').nth(i).click();
    await question.locator('[data-check-button]').click();
  }
  await question.getByRole('button', { name: 'Show me the answer' }).click();
  const right = await question.locator('[data-correct="true"] .option-text').evaluateAll((all) => all.map((o) => o.firstChild!.textContent!.trim()));
  for (const text of right) await expect(question.locator('[data-feedback]')).toContainText(text);
});

test('where one answer is right, Tab goes to the options and the arrows go through them', async ({ page }) => {
  await page.goto('/lessons/drawing-samples/');
  await everyStep(page);
  const question = page.locator('[data-choice][data-single="true"]').first();
  const options = question.getByRole('radio');
  const last = (await options.count()) - 1;
  await options.first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(options.nth(1)).toBeFocused();
  await expect(options.nth(1)).toBeChecked();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(options.nth(last)).toBeChecked();
  await expect(question.getByRole('radio', { checked: true })).toHaveCount(1);
  await expect(question.locator('[data-choice-option][tabindex="0"]')).toHaveCount(1);
});

// The page and the script each have to get this right, and once they didn't agree on what "no" looks like.
test('a percentage is as good as the number it stands for', async ({ page }) => {
  await page.goto('/lessons/draw-the-graph/');
  await everyStep(page);
  const question = page.locator('[data-check][data-answer="0.64"]');
  for (const [typed, says] of [['64', '100 times too big'], ['64%', 'Right.']]) {
    await question.locator('[data-input]').fill(typed);
    await question.locator('[data-check-button]').click();
    await expect(question.locator('[data-feedback]')).toContainText(says);
  }
});

test('a hint that opens by itself is read out, even after one that was asked for', async ({ page }) => {
  await page.goto(LESSON);
  await everyStep(page);
  const question = step(page, 2);
  const place = question.locator('[data-hint-place]');
  await question.getByRole('button', { name: 'Give me a hint' }).click();
  // The focus goes there, and that reads it already.
  await expect(place).toHaveAttribute('aria-live', 'off');
  await page.getByRole('button', { name: 'Start this lesson over' }).click();
  await page.getByRole('button', { name: 'Press again to clear your answers' }).click();
  await expect(place).toHaveAttribute('aria-live', 'polite');
});

test('the keyboard goes to a hint that was asked for, and to Continue after an answer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 520 });
  await page.goto(LESSON);
  await next(page, 1);
  const question = step(page, 2);
  await question.getByRole('button', { name: 'Give me a hint' }).click();
  await expect(question.locator('[data-hint]')).toBeFocused();
  await question.locator('[data-input]').fill('-4');
  await question.locator('[data-check-button]').click();
  await expect(question.locator('[data-onward]')).toBeFocused();
  await expect(question.locator('[data-onward]')).toBeInViewport({ ratio: 1 });
});

test('finishing the last lesson of a module says which ones are left, and celebrates once none are', async ({ page }) => {
  await page.goto(`/lessons/${MODULE_END}/`);
  await finish(page, REST.slice(1));
  await doAllButTheFirst(page, MODULE_END);
  await next(page, 1);
  await expect(page.getByRole('heading', { name: "That's the lesson." })).toBeVisible();
  await expect(page.locator('[data-left]:visible')).toHaveCount(1);
  await expect(page.locator('[data-finish] .cap')).toBeHidden();

  await page.locator('[data-left]:visible a').click();
  await expect(page).toHaveURL(new RegExp(REST[0]));
  await doAllButTheFirst(page, REST[0]);
  await next(page, 1);
  await expect(page.getByRole('heading', { name: "That's the whole module." })).toBeVisible();
  await expect(page.locator('[data-finish] .cap')).toBeVisible();
  // Not back to the second one, which is done.
  await expect(page.locator('[data-finish] a.go:visible')).toHaveText('Start the next module');
});

test('the end of a lesson leads to the next one that is not done yet', async ({ page }) => {
  await page.goto(LESSON);
  await finish(page, REST.slice(1, 3));
  await doAllButTheFirst(page, REST[0]);
  await next(page, 1);
  const onward = page.locator('[data-finish] a.go:visible');
  await expect(onward).toHaveText('Next lesson');
  await expect(onward).toHaveAttribute('href', `/lessons/${REST[3]}/`);
});

test('checking the same wrong number again is not another try, and an empty box is none at all', async ({ page }) => {
  await page.goto(LESSON);
  await next(page, 1);
  const question = step(page, 2);
  const check = async (typed: string) => {
    await question.locator('[data-input]').fill(typed);
    await question.locator('[data-check-button]').click();
  };
  await check(' ');
  await expect(question.locator('[data-feedback]')).toHaveText('Type a number first.');
  for (let i = 0; i < 3; i++) await check('5');
  await expect(question.locator('[data-feedback]')).not.toBeEmpty();
  await expect(question.locator('[data-hint]')).toBeHidden();
  await check('6');
  await expect(question.locator('[data-hint]')).toBeVisible();
});

test.describe('the offer of a hint', () => {
  const offer = (page: Page) => page.locator('[data-hint-offer]');
  const hintOf = (page: Page, n: number) => page.locator('[data-step]:has([data-hint])').nth(n);
  test.beforeEach(({ page }) => page.clock.install());

  test('comes after a minute, for the question they are on', async ({ page }) => {
    await page.goto(LESSON);
    await everyStep(page);
    const second = hintOf(page, 1);
    await second.scrollIntoViewIfNeeded();
    // Something is wrong with it, whichever kind it is.
    const wrong = second.locator('[data-correct="false"]').first();
    if (await wrong.count()) await wrong.click();
    else await second.locator('[data-input]').fill('12345');
    await second.locator('[data-check-button]').click();
    await page.clock.runFor(50_000);
    // Still busy.
    await page.keyboard.press('Shift');
    await page.clock.runFor(50_000);
    await expect(offer(page)).toBeHidden();
    await page.clock.runFor(15_000);
    await offer(page).getByRole('button', { name: 'Want a hint?' }).click();
    await expect(second.locator('[data-hint]')).toBeVisible();
    await expect(offer(page)).toBeHidden();
  });

  test('gives the focus back when it is not wanted', async ({ page }) => {
    await page.goto(LESSON);
    await next(page, 1);
    const box = step(page, 2).locator('[data-input]');
    await box.focus();
    await page.clock.runFor(65_000);
    await expect(offer(page)).toBeVisible();
    await expect(box).toBeFocused();
    await page.getByRole('button', { name: 'No thanks' }).focus();
    await page.keyboard.press('Enter');
    await expect(offer(page)).toBeHidden();
    await expect(box).toBeFocused();
    // Asked once, answered once.
    await page.keyboard.press('Shift');
    await page.clock.runFor(130_000);
    await expect(offer(page)).toBeHidden();
  });

  test('waits until they are back', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(document, 'hidden', { get: () => !!(window as any).away }));
    await page.goto(LESSON);
    await next(page, 1);
    await page.evaluate(() => ((window as any).away = true));
    await page.clock.runFor(100_000);
    await expect(offer(page)).toBeHidden();
    await page.evaluate(() => ((window as any).away = false));
    await page.clock.runFor(65_000);
    await expect(offer(page)).toBeVisible();
  });
});

test('a tab that opened in the background is not a visit', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(document, 'hidden', { get: () => !(window as any).looking }));
  const seen = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes(':lesson:')));
  await page.goto(LESSON);
  await page.waitForTimeout(3000);
  expect(await seen()).toEqual([]);
  await page.evaluate(() => ((window as any).looking = true));
  await expect.poll(seen).toHaveLength(1);
});

test("the next step's widget is loaded before the step is open", async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => asked.push(new URL(r.url()).pathname));
  await page.goto('/lessons/why-pre-ln/');
  const widget = step(page, 2).locator('astro-island');
  const file = await widget.getAttribute('component-url');
  await expect.poll(() => asked).toContain(file);
  await expect(widget).toHaveAttribute('ssr');
  await expect(counter(page)).toContainText('Step 1 of');
});

test('taps on Continue before the lesson has loaded count as one', async ({ page }) => {
  let go = () => {};
  const slow = new Promise<void>((resolve) => (go = resolve));
  await page.route(PLAYER, async (route) => (await slow, route.continue()));
  await page.goto(LESSON, { waitUntil: 'commit' });
  const onward = step(page, 1).locator('[data-continue]');
  await onward.click();
  await onward.click();
  await expect(onward).toHaveAttribute('aria-busy', 'true');
  await expect(step(page, 2)).toBeHidden();
  go();
  await expect(counter(page)).toContainText('Step 2 of');
  await expect(step(page, 2)).toBeVisible();
});

test('an early tap on a button that this lesson no longer has does nothing', async ({ page }) => {
  await page.goto('/lessons');
  await finish(page, REST.slice(0, 1));
  let go = () => {};
  const slow = new Promise<void>((resolve) => (go = resolve));
  await page.route(PLAYER, async (route) => (await slow, route.continue()));
  await page.goto(LESSON, { waitUntil: 'commit' });
  await step(page, 1).locator('[data-continue]').click();
  go();
  await expect(counter(page)).toHaveText(/^(\d+) of \1 steps$/);
  await page.waitForTimeout(500);
  await expect(page.locator('[data-finish]')).not.toBeFocused();
  await expect(page.locator('[data-finish]')).not.toBeInViewport();
});

test("a lesson whose script can't load says so, and can still be read", async ({ page }) => {
  let isGone = true;
  await page.route(PLAYER, (route) => (isGone ? route.fulfill({ status: 404 }) : route.continue()));
  await page.goto(LESSON);
  const note = page.getByText("Part of this page didn't load, so some of its buttons don't work yet.");
  await expect(note).toBeInViewport();
  await expect(page.locator('[data-step]').last()).toBeVisible();
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
  isGone = false;
  await note.getByRole('button', { name: 'Try again' }).click();
  await expect(note).toHaveCount(0);
  await expect(counter(page)).toContainText('Step 1 of');
});

test("a widget that can't load says so, and trying again keeps your place", async ({ page }) => {
  let isGone = true;
  await page.route(WIDGET, (route) => (isGone ? route.fulfill({ status: 404 }) : route.continue()));
  await page.goto('/lessons/why-pre-ln/');
  await next(page, 1);
  const note = step(page, 2).getByText("This didn't load, so nothing in it works yet.");
  await expect(note).toBeVisible();
  isGone = false;
  await note.getByRole('button', { name: 'Try again' }).click();
  await expect(note).toHaveCount(0);
  await expect(step(page, 2)).toHaveAttribute('data-state', 'open');
  await expect(step(page, 2).locator('astro-island[ssr]')).toHaveCount(0);
});

test('says so when the browser keeps nothing, and works all the same', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError');
    };
  });
  await page.goto(LESSON);
  // On the first screen, before there is anything to lose.
  await expect(page.getByText("This browser won't let Tinker save anything")).toBeInViewport();
  await next(page, 1);
  await expect(counter(page)).toContainText('Step 2 of');
});
