import { makeAccount } from '../support/account';
import { expect, test, type BrowserContext, type Page } from './site';

/**
 * What someone with an account sees on the pages that are built ahead of time,
 * and above all what happens when the network is slow or gone. The account is
 * made up. scripts/qa/account.mjs goes through the real thing.
 */

const LESSON = '/lessons/quantities-live-on-a-line/';
const SLUG = 'quantities-live-on-a-line';
const counter = (page: Page) => page.locator('[data-step-counter]');
const finished = { firstSeen: 1, lastSeen: 2, finished: 2, restarts: 0, steps: [] };

let server: ReturnType<typeof makeAccount>['server'];
async function connect(context: BrowserContext): Promise<void> {
  const account = makeAccount();
  server = account.server;
  server.user = 'ada';
  await context.route('**/api/**', async (route) => {
    const request = route.request();
    const reply = await account.reply({ method: request.method(), path: new URL(request.url()).pathname, body: request.postDataJSON(), as: request.headers()['x-tinker-account'] });
    if (reply === 'offline') await route.abort();
    else if (reply.status === 204) await route.fulfill({ status: 204 });
    else await route.fulfill({ status: reply.status, json: reply.body ?? null });
  });
}
test.beforeEach(({ context }) => connect(context));

/** Holds up one kind of request until it is let go. */
function hold(path: string): () => void {
  let go = () => {};
  const held = new Promise<void>((resolve) => (go = resolve));
  server.meanwhile = (asked) => (asked.path === path ? held : undefined);
  return go;
}

/** The server answers again and the browser says so. More than once, because a request from before may still be about to fail. */
const reconnect = (page: Page, check: () => Promise<void> | void) =>
  expect(async () => {
    server.down = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await check();
  }).toPass({ timeout: 15_000 });

test('a lesson finished on another device opens finished, with the way to the review', async ({ page }) => {
  server.lessons[SLUG] = finished;
  server.due = 3;
  await page.goto(LESSON);
  await expect(counter(page)).toHaveText(/^(\d+) of \1 steps$/);
  await expect(page.getByRole('link', { name: '3 questions are ready to review' })).toBeVisible();
});

test('starting over is not undone by an account that answers late', async ({ page }) => {
  server.lessons[SLUG] = { ...finished, finished: null, steps: ['the-smaller-one'] };
  const go = hold('/api/me/state');
  await page.goto(LESSON);
  await page.locator('[data-step]').first().locator('[data-continue]').click();
  await page.getByRole('button', { name: 'Start this lesson over' }).click();
  await page.getByRole('button', { name: 'Press again to clear your answers' }).click();
  go();
  await expect.poll(() => server.lessons[SLUG].restarts).toBe(1);
  await expect(counter(page)).toContainText('Step 1 of');
});

test('steps done without a connection arrive when it is back', async ({ page }) => {
  await page.goto(LESSON);
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
  server.down = true;
  await page.locator('[data-step]').first().locator('[data-continue]').click();
  await expect(counter(page)).toContainText('Step 2 of');
  expect(server.lessons[SLUG]?.steps ?? []).toEqual([]);
  await reconnect(page, () => expect(server.lessons[SLUG]?.steps).toHaveLength(1));
});

test('nobody looks signed out just because the server is away', async ({ page }) => {
  await page.goto('/lessons');
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
  server.down = true;
  await page.reload();
  await page.waitForTimeout(500);
  await expect(page.locator('.sign-in')).toBeHidden();
  await reconnect(page, () => expect(page.getByRole('button', { name: 'Your account' })).toBeVisible({ timeout: 500 }));
});

test('search results stay open when the account answers late', async ({ page }) => {
  server.lessons[SLUG] = finished;
  const go = hold('/api/me/state');
  await page.goto('/lessons');
  await page.getByLabel('Find a lesson').fill('softmax');
  const hits = page.locator('[data-hits] li');
  // The words of every step arrive a moment after the titles.
  await expect(hits.locator('p a').first()).toBeVisible();
  const found = await hits.count();
  go();
  await expect(page.locator(`[data-map] [data-lesson="${SLUG}"]`)).toHaveAttribute('data-progress', 'finished');
  await expect(hits.first()).toBeVisible();
  expect(await hits.count()).toBe(found);
});

test('the start button goes where the quiz said, until a lesson is opened', async ({ page }) => {
  server.placement = { entry_module: 'm5-calculus', taken_at: '2026-06-01T12:00:00Z' };
  await page.goto('/lessons');
  const go = page.locator('[data-start-go]');
  await expect(go).toHaveAttribute('href', '/lessons/what-is-a-derivative/');
  await expect(page.locator('#m5')).toHaveAttribute('open', '');
  server.lessons['the-chain-rule'] = { ...finished, lastSeen: Date.parse('2026-06-02T12:00:00Z') };
  await page.reload();
  await expect(go).toHaveAttribute('href', '/lessons/second-derivatives-and-finding-optima/');
});

test.describe('notes', () => {
  const open = (page: Page) => page.getByRole('button', { name: 'Notes' }).click();
  const box = (page: Page) => page.getByRole('textbox', { name: 'Notes' });

  test('close with Escape while they are still loading', async ({ page }) => {
    const go = hold(`/api/notes/${SLUG}`);
    await page.goto(LESSON);
    await open(page);
    await expect(page.getByText('Getting your notes')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Notes' })).toBeFocused();
    go();
  });

  test('show what another device wrote since they were last open', async ({ page }) => {
    server.note = { body: 'from the phone', updatedAt: 'v1' };
    await page.goto(LESSON);
    await open(page);
    await expect(box(page)).toHaveValue('from the phone');
    await expect(box(page)).toBeFocused();
    await page.keyboard.press('Escape');
    server.note = { body: 'from the phone, later', updatedAt: 'v2' };
    await open(page);
    await expect(box(page)).toHaveValue('from the phone, later');
  });

  test('are never in the way of a hint, or the other way round', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await page.clock.install();
    await page.goto(LESSON);
    await page.locator('[data-step]').first().locator('[data-continue]').click();
    await open(page);
    await expect(box(page)).toBeFocused();
    const offer = page.locator('[data-hint-offer]');
    await page.clock.runFor(100_000);
    await expect(offer).toBeHidden();
    // Back to the question, with the notes still open.
    await page.locator('[data-step][data-state="open"]').focus();
    await page.clock.runFor(65_000);
    await expect(offer).toBeVisible();
    await page.clock.runFor(1_000);
    const [notes, otter] = [(await page.getByRole('dialog').boundingBox())!, (await offer.boundingBox())!];
    expect(notes.y + notes.height).toBeLessThanOrEqual(otter.y);
    expect(notes.y).toBeGreaterThanOrEqual(0);
  });

  test('are safe without a connection, say so, and arrive when it is back', async ({ page }) => {
    await page.goto(LESSON);
    await open(page);
    await expect(box(page)).toBeFocused();
    server.down = true;
    await box(page).fill('Zero is neither.');
    await expect(page.getByText('These are safe in this browser.')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Notes, not in your account yet' })).toBeVisible();
    await page.reload();
    await reconnect(page, () => expect(server.note?.body).toBe('Zero is neither.'));
  });
});

test('a takeaway that could not be read is never offered as an empty box', async ({ page }) => {
  // The box is on the last lesson of a module, once it is finished.
  const last = 'variables-expressions-equations';
  server.lessons[last] = finished;
  server.keyIdea = { text: 'Do the same to both sides.', written_at: Date.now() - 60_000 };
  let fail = true;
  server.meanwhile = ({ path }) => void (server.down = fail && path.endsWith('/key-idea'));
  await page.goto(`/lessons/${last}/`);
  const form = page.locator('[data-key-idea-form]');
  await expect(form.getByText("What you wrote here before didn't load.")).toBeVisible();
  await expect(form.getByRole('textbox')).not.toBeEditable();
  fail = false;
  await form.getByRole('button', { name: 'Try again' }).click();
  await expect(form.getByRole('textbox')).toHaveValue('Do the same to both sides.');
  await form.getByRole('textbox').fill('What you do to one side, do to the other.');
  await form.getByRole('button', { name: 'Save it' }).click();
  await expect(form.getByText('Saved.')).toBeVisible();
  expect(server.keyIdea.text).toBe('What you do to one side, do to the other.');
  await form.getByRole('textbox').fill('Something else');
  await expect(form.getByText('Saved.')).toBeHidden();
});

test('signing out says so when this browser cannot keep what has not arrived', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError');
    };
  });
  await page.goto(LESSON);
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
  server.meanwhile = ({ path }) => void (server.down = path === '/api/progress');
  await page.locator('[data-step]').first().locator('[data-continue]').click();
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByText("This browser can't keep it for you, so it will be gone.")).toBeVisible();
});

test('signing out warns about work that has not arrived, and keeps it for next time', async ({ page }) => {
  await page.goto(LESSON);
  await expect(page.getByRole('button', { name: 'Your account' })).toBeVisible();
  server.meanwhile = ({ path }) => void (server.down = path === '/api/progress');
  await page.locator('[data-step]').first().locator('[data-continue]').click();
  await page.getByRole('button', { name: 'Your account' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByText("Some of your latest work isn't in your account yet.")).toBeVisible();
  await page.getByRole('button', { name: 'Sign out anyway' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('.sign-in')).toBeVisible();
  // For whoever is next, this is a new browser.
  await page.goto(LESSON);
  await expect(counter(page)).toContainText('Step 1 of');

  server.meanwhile = undefined;
  server.down = false;
  server.user = 'ada';
  await page.goto('/lessons');
  await expect.poll(() => server.lessons[SLUG]?.steps.length).toBe(1);
});
