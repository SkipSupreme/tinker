import { expect, test, type Page } from '@playwright/test';
import type { LessonRecord } from '../../src/lib/lesson-record';

/** scripts/qa walks every lesson from start to end. This is what happens off that path. */

const LESSON = '/lessons/quantities-live-on-a-line/';
/** The last one of a module of five. */
const [MODULE_END, REST] = ['variables-expressions-equations', ['quantities-live-on-a-line', 'there-are-only-two-operations', 'a-fraction-is-one-number', 'expressions-are-trees']];
const step = (page: Page, n: number) => page.locator('[data-step]').nth(n - 1);
const next = (page: Page, n: number) => step(page, n).locator('[data-continue]').click();
const counter = (page: Page) => page.locator('[data-step-counter]');
const everyStep = (page: Page) => page.getByRole('button', { name: 'Show every step' }).click();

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
  await page.getByRole('button', { name: 'Tap again to clear your answers' }).click();
  await expect(counter(page)).toContainText('Step 1 of');
  await page.reload();
  await expect(counter(page)).toContainText('Step 1 of');
  await next(page, 1);
  await expect(step(page, 2).locator('[data-input]')).toHaveValue('');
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
  const wrong = question.locator('[data-correct="false"]').first();
  for (let i = 0; i < 3; i++) {
    if ((await wrong.getAttribute('aria-pressed')) !== 'true') await wrong.click();
    await question.locator('[data-check-button]').click();
  }
  await question.getByRole('button', { name: 'Show me the answer' }).click();
  const right = await question.locator('[data-correct="true"] .option-text').evaluateAll((all) => all.map((o) => o.firstChild!.textContent!.trim()));
  for (const text of right) await expect(question.locator('[data-feedback]')).toContainText(text);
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
  await expect(page.getByRole('heading', { name: "That's all of Pre-algebra." })).toBeVisible();
  await expect(page.locator('[data-finish] .cap')).toBeVisible();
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

test("a widget that can't load says so, and trying again keeps your place", async ({ page }) => {
  let isGone = true;
  await page.route(/\/LnPlacementGrad\.[^/]*\.js/, (route) => (isGone ? route.fulfill({ status: 404 }) : route.continue()));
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
