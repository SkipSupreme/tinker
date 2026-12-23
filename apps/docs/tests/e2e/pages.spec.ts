import { expect, test, type Page } from '@playwright/test';
import { ITEMS } from '../../src/lib/diagnostic/items';

/** Lessons and accounts have their own walks in scripts/qa. This is everything in front of them. */

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
});

/** Astro has started the interactive parts of the page. */
const started = (page: Page) => expect(page.locator('astro-island[ssr][client="load"]')).toHaveCount(0);

test.describe('home', () => {
  test('the otter rides the wave and the slope follows', async ({ page }) => {
    await page.goto('/');
    await started(page);
    const otter = page.getByRole('slider', { name: /surfboard/ });
    const before = await otter.getAttribute('aria-valuetext');
    await otter.focus();
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
    await expect(otter).not.toHaveAttribute('aria-valuetext', before!);
  });

  test('dragging the training run turns noise into a play', async ({ page }) => {
    await page.goto('/');
    const run = page.getByRole('slider', { name: 'Drag to train it' });
    await run.scrollIntoViewIfNeeded();
    await expect(page.locator('astro-island[ssr]', { has: run })).toHaveCount(0);
    await run.focus();
    await page.keyboard.press('End');
    await expect(page.getByText('After 2,000 steps')).toBeVisible();
    await expect(page.getByText('CORIOLANUS:')).toBeVisible();
  });

  test('the green button leads to the first lesson, and later to wherever you were', async ({ page }) => {
    await page.goto('/');
    const go = page.locator('.hero a.button.go');
    await expect(go).toHaveText('Start learning for free');
    await go.click();
    await expect(page).toHaveURL(/\/lessons\/quantities-live-on-a-line/);
    await page.locator('[data-step][data-state="open"] [data-continue]').click();
    await page.goto('/');
    await expect(go).toHaveText('Continue');
  });
});

test.describe('course', () => {
  test('finds a lesson by what is in it', async ({ page }) => {
    await page.goto('/lessons');
    const box = page.getByLabel('Find a lesson');
    await box.fill('dot product');
    await expect(page.locator('[data-lesson="dot-products"]')).toBeVisible();
    await expect(page.locator('[data-lesson="quantities-live-on-a-line"]')).toBeHidden();
    await box.fill('zebra crossing');
    await expect(page.getByText('No lesson matches that. Try fewer words.')).toBeVisible();
    await box.press('Escape');
    await expect(page.locator('[data-module]').first()).toBeVisible();
  });

  test('a link to a module opens it', async ({ page }) => {
    await page.goto('/lessons#m12');
    await expect(page.locator('#m12')).toHaveAttribute('open', '');
    await expect(page.locator('#m12 [data-lesson]').first()).toBeVisible();
  });
});

test.describe('quiz', () => {
  test('a tap before it has loaded counts once it has', async ({ page }) => {
    let go = () => {};
    const slow = new Promise<void>((resolve) => (go = resolve));
    await page.route(/\/Diagnostic\.(svelte|[^/]*\.js)/, async (route) => (await slow, route.continue()));
    // In Safari the page has not loaded until this script has.
    await page.goto('/diagnostic', { waitUntil: 'domcontentloaded' });
    const start = page.getByRole('button', { name: 'Start the quiz' });
    await start.click();
    await start.click();
    await expect(start).toHaveAttribute('aria-busy', 'true');
    go();
    await expect(page.getByText('Question 1')).toBeVisible();
  });

  test('someone who knows it all skips the math', async ({ page }) => {
    await page.goto('/diagnostic');
    await started(page);
    await page.getByRole('button', { name: 'Start the quiz' }).click();
    for (let n = 1; n <= 9; n++) {
      if (!(await page.getByText(`Question ${n}`, { exact: true }).isVisible())) break;
      const prompt = await page.getByRole('heading', { level: 1 }).innerText();
      const right = ITEMS.find((item) => item.prompt === prompt)!.choices.find((c) => c.correct)!;
      await page.locator('.option', { has: page.getByText(right.text, { exact: true }) }).click();
      await page.getByRole('button', { name: 'Next' }).click();
    }
    await expect(page.getByRole('heading', { name: 'Start with Information theory.' })).toBeVisible();
    await expect(page.getByText('you know this', { exact: true })).toHaveCount(7);
  });
});
