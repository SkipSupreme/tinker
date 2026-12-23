import { expect, test, type Page } from '@playwright/test';

/** scripts/qa walks every lesson from start to end. This is what happens off that path. */

const LESSON = '/lessons/quantities-live-on-a-line/';
const step = (page: Page, n: number) => page.locator('[data-step]').nth(n - 1);
const next = (page: Page, n: number) => step(page, n).locator('[data-continue]').click();
const counter = (page: Page) => page.locator('[data-step-counter]');

test('a lesson with every step showing still waits for the ones that were skipped', async ({ page }) => {
  await page.goto(LESSON);
  const last = await page.locator('[data-step]').count();
  await page.getByRole('button', { name: 'Show every step' }).click();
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

test('the same lesson in two tabs never goes backward', async ({ page, context }) => {
  const behind = await context.newPage();
  await page.goto(LESSON);
  await behind.goto(LESSON);
  await next(page, 1);
  await step(page, 2).locator('[data-input]').fill('-4');
  await step(page, 2).locator('[data-check-button]').click();
  await step(page, 2).locator('[data-onward]').click();
  await next(page, 3);
  await expect(counter(page)).toContainText('Step 4 of');

  await next(behind, 1);
  await behind.reload();
  await expect(counter(behind)).toContainText('Step 4 of');
});

test('a screen reader hears which options were right, and nobody else sees it', async ({ page }) => {
  await page.goto(LESSON);
  await page.getByRole('button', { name: 'Show every step' }).click();
  const question = page.locator('[data-step][data-choice]').first();
  for (const right of await question.locator('[data-correct="true"]').all()) await right.click();
  await question.locator('[data-check-button]').click();
  const option = question.locator('[data-correct="true"]').first();
  await expect(option).toHaveAccessibleName(/Right\.$/);
  const verdict = await option.locator('[data-verdict]').boundingBox();
  expect(verdict!.width).toBeLessThanOrEqual(1);
});
