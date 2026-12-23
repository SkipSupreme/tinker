import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { browser, SITE } from '../../tests/support/auth';
import { env } from '../../tests/support/cloudflare-workers';
import { makeTestDb, type TestDb } from '../../tests/support/d1';
import { requireAdmin } from './admin';
import type { AuthEnv } from './auth';
import { user } from './schema';

vi.mock('./email', () => ({ sendPasswordReset: async () => {} }));

let db: TestDb;
beforeEach(() => void (db = makeTestDb()));
afterEach(() => db.close());

/** What an admin page would say to this browser. */
async function ask(who: ReturnType<typeof browser>): Promise<number | string> {
  const guard = await requireAdmin(new Request(`${SITE}/admin`, { headers: { cookie: who.cookie() } }), env as unknown as AuthEnv);
  return guard.ok ? guard.email : guard.response.status;
}

it('lets admins in, and tells everybody else that there is nothing here', async () => {
  const [ada, visitor] = [browser(db), browser(db)];
  await ada.signUp('ada@example.com', 'correcthorse1');
  expect(await ask(visitor)).toBe(404);
  expect(await ask(ada)).toBe(404);
  await db.client.update(user).set({ role: 'admin' }).where(eq(user.email, 'ada@example.com'));
  expect(await ask(ada)).toBe('ada@example.com');
  await ada.post('/sign-out');
  expect(await ask(ada)).toBe(404);
});

it('does not let anybody sign up as an admin', async () => {
  const eve = browser(db);
  await eve.post('/sign-up/email', { email: 'eve@example.com', password: 'correcthorse1', name: 'Eve', role: 'admin' });
  await eve.signUp('eve@example.com', 'correcthorse1');
  expect((await db.client.select().from(user)).map((u) => u.role)).toEqual(['user']);
  expect(await ask(eve)).toBe(404);
});
