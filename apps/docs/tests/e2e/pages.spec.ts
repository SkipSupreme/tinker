import { ITEMS } from '../../src/lib/diagnostic/items';
import { expect, test, type Locator, type Page } from './site';

/** Lessons and accounts have their own walks in scripts/qa. This is everything in front of them. */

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
    const run = page.getByRole('slider', { name: 'Drag to see it learn' });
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
    const hits = page.locator('[data-hits] li');
    await box.fill('dot product');
    await expect(hits.first()).toHaveAttribute('data-lesson', 'dot-products');
    await expect(page.locator('[data-map]')).toBeHidden();
    await box.fill('zebra crossing');
    await expect(page.getByText('No lesson has that in it.')).toBeVisible();
    await box.press('Escape');
    await expect(page.locator('[data-module]').first()).toBeVisible();
    await expect(hits).toHaveCount(0);
  });

  test('finds the step that explains a word, and keeps the search for the way back', async ({ page }) => {
    await page.goto('/lessons');
    await page.getByLabel('Find a lesson').fill('Logits');
    const step = page.locator('[data-hits] p a').first();
    await expect(step).toHaveText('Where the chances come from');
    await step.click();
    await expect(page.locator('#where-the-chances-come-from')).toBeInViewport();
    await page.goBack();
    await expect(page.getByLabel('Find a lesson')).toHaveValue('Logits');
    await expect(step).toBeVisible();
  });

  test('a link to a module opens it', async ({ page }) => {
    await page.goto('/lessons#m12');
    await expect(page.locator('#m12')).toHaveAttribute('open', '');
    await expect(page.locator('#m12 [data-lesson]').first()).toBeVisible();
  });
});

/** Text as it stands in items.ts, with the formulas between dollar signs. */
const written = (what: Locator) =>
  what.evaluateAll((all) =>
    all.map((el) => {
      const copy = el.cloneNode(true) as HTMLElement;
      for (const formula of copy.querySelectorAll('.katex')) formula.replaceWith(`$${formula.querySelector('annotation')!.textContent}$`);
      return copy.textContent!.trim();
    }),
  );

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
      const [prompt] = await written(page.getByRole('heading', { level: 1 }));
      const right = ITEMS.find((item) => item.prompt === prompt)!.choices.find((c) => c.correct)!;
      const options = page.getByRole('radio');
      await options.nth((await written(options)).indexOf(right.text)).click();
      await page.getByRole('button', { name: 'Next' }).click();
    }
    await expect(page.getByRole('heading', { name: 'Start with Information theory.' })).toBeVisible();
    await expect(page.getByText('you know this', { exact: true })).toHaveCount(7);
  });
});

test.describe('addresses', () => {
  test('that people and password managers know lead somewhere', async ({ request }) => {
    for (const [from, to] of [['/.well-known/change-password', '/me'], ['/courses/ml-math', '/lessons/']]) {
      const { status, headers } = await request.get(from, { maxRedirects: 0 }).then((r) => ({ status: r.status(), headers: r.headers() }));
      expect(status, from).toBeGreaterThanOrEqual(301);
      expect(status, from).toBeLessThan(309);
      expect(new URL(headers.location, 'http://site').pathname, from).toBe(to);
    }
  });

  test('that are for the owner show the same page as any other that leads nowhere', async ({ request }) => {
    const pages = await Promise.all(['/nothing-here', '/admin', '/admin/users'].map((path) => request.get(path)));
    const [nowhere, ...rest] = await Promise.all(pages.map(async (r) => ({ status: r.status(), text: await r.text(), type: r.headers()['content-type'] })));
    expect(nowhere).toMatchObject({ status: 404, text: expect.stringContaining('There is no page here.') });
    for (const page of rest) expect(page).toEqual(nowhere);
  });

  test("don't turn the site into somebody's picture service", async ({ request }) => {
    expect((await request.get('/_image?href=https%3A%2F%2Fexample.com%2Fcat.png&w=9&f=webp')).status()).toBe(403);
  });
});

for (const path of ['/', '/lessons/', '/lessons/quantities-live-on-a-line/', '/diagnostic/']) {
  test(`${path} stays where it is while it loads`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chrome measures this');
    await page.addInitScript(() => {
      const moved = { by: 0, what: [] as string[] };
      Object.assign(window, { moved });
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean; sources: { node: Node | null }[] })[]) {
          if (e.hadRecentInput) continue;
          moved.by += e.value;
          moved.what.push(...e.sources.map((s) => (s.node instanceof Element ? s.node.outerHTML : (s.node?.textContent ?? '')).slice(0, 80)));
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    // As slow as a phone in a train, so that the letters come last.
    await page.route(/\.woff2$/, async (route) => (await new Promise((later) => setTimeout(later, 700)), route.continue()));
    await page.goto(path, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    const { by, what } = await page.evaluate(() => (window as unknown as { moved: { by: number; what: string[] } }).moved);
    // Google calls a page steady up to 0.1. https://web.dev/articles/cls
    expect(by, what.join('\n')).toBeLessThan(0.05);
  });
}

test('search engines can read what the pages are about', async ({ page }) => {
  for (const [path, type] of [['/', 'WebSite'], ['/lessons/', 'Course'], ['/lessons/quantities-live-on-a-line/', 'LearningResource']]) {
    await page.goto(path);
    const about = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
    expect(JSON.stringify(about), path).toContain(`"@type":"${type}"`);
  }
});
