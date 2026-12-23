import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as me from '../../src/pages/api/me/index';
import { emailDrop, user } from '../../src/server/schema';
import { browser } from '../support/auth';
import { makeTestDb, type TestDb } from '../support/d1';

vi.mock('../../src/server/email', () => ({ sendPasswordReset: async () => {} }));

let db: TestDb;
beforeEach(() => {
  db = makeTestDb();
});
afterEach(() => db.close());

it('deletes everything about someone, even if they have sent a newsletter', async () => {
  const [ada, bob] = [browser(db), browser(db)];
  await bob.signUp('bob@example.com', 'correcthorse1');
  await ada.signUp('ada@example.com', 'correcthorse1');
  const { id } = db.client.select().from(user).all().find((u) => u.email === 'ada@example.com')!;
  db.client.insert(emailDrop).values({ id: 'news', subject: 's', bodyMd: 'b', targetCount: 1, sentCount: 1, sentAt: new Date(), sentByUserId: id }).run();
  await ada.post('/request-password-reset', { email: 'ada@example.com' });

  expect((await ada.call(me, 'DELETE', '/api/me')).status).toBe(204);

  expect(await ada.whoami()).toBeNull();
  expect(await bob.whoami()).toBe('bob@example.com');
  expect(db.client.select().from(emailDrop).all()).toHaveLength(1);
  const tables = db.sqlite.prepare("select name from sqlite_master where type = 'table'").pluck().all() as string[];
  // The count of delete attempts is keyed by id, says nothing else, and is swept out after a minute.
  for (const table of tables.filter((t) => t !== 'rate_limit')) {
    expect(JSON.stringify(db.sqlite.prepare(`select * from "${table}"`).all()), table).not.toContain(id);
  }
});
