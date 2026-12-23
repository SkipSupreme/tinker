import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as me from '../../src/pages/api/me/index';
import * as state from '../../src/pages/api/me/state';
import { emailDrop, user, verification } from '../../src/server/schema';
import { browser } from '../support/auth';
import { makeTestDb, type TestDb } from '../support/d1';

vi.mock('../../src/server/email', () => ({ sendPasswordReset: async () => {} }));

let db: TestDb;
beforeEach(() => void (db = makeTestDb()));
afterEach(() => db.close());

/** Every row of every table, as one string to look for somebody in. */
function everything(): string {
  const tables = db.sqlite.prepare("select name from sqlite_master where type = 'table'").pluck().all() as string[];
  return JSON.stringify(tables.map((t) => [t, db.sqlite.prepare(`select * from "${t}"`).all()]));
}

/** Puts a row about somebody in every table that can have one, so that a new table is in here from its first day. */
function fillEveryTable(id: string): string[] {
  const all = (sql: string) => db.sqlite.prepare(sql).all() as Record<string, string | number | null>[];
  return all("select name from sqlite_master where type = 'table'").flatMap(({ name: table }) => {
    const whose = all(`pragma foreign_key_list("${table}")`).find((k) => k.table === 'user')?.from;
    if (!whose) return [];
    const columns = all(`pragma table_info("${table}")`).filter((c) => c.name === whose || c.pk || (c.notnull && c.dflt_value === null));
    const values = columns.map((c) => (c.name === whose ? id : String(c.type).toLowerCase() === 'text' ? 'x' : 1));
    db.sqlite.prepare(`insert or ignore into "${table}" (${columns.map((c) => `"${c.name}"`)}) values (${columns.map(() => '?')})`).run(...values);
    expect(JSON.stringify(all(`select * from "${table}"`)), String(table)).toContain(id);
    return [String(table)];
  });
}

/** Ada has sent a newsletter, has asked for a reset link, and has used the site enough to be counted. */
async function meetAda() {
  const ada = browser(db);
  await ada.signUp('ada@example.com', 'correcthorse1');
  const id = await ada.id();
  await db.client.insert(emailDrop).values({ id: 'news', subject: 's', bodyMd: 'b', targetCount: 1, sentCount: 1, sentAt: new Date(), sentByUserId: id });
  await ada.post('/request-password-reset', { email: 'ada@example.com' });
  await ada.call(state, 'GET', '/api/me/state');
  expect(await db.client.select().from(verification)).toHaveLength(1);
  return { ada, id };
}

it('deletes everything about someone, even if they have sent a newsletter', async () => {
  const bob = browser(db);
  await bob.signUp('bob@example.com', 'correcthorse1');
  const { ada, id } = await meetAda();
  expect(fillEveryTable(id).length).toBeGreaterThan(8);

  expect((await ada.call(me, 'DELETE', '/api/me', { as: id })).status).toBe(204);

  expect(ada.cookie()).not.toContain('session_token');
  expect(await ada.whoami()).toBeNull();
  expect(await bob.whoami()).toBe('bob@example.com');
  expect(await db.client.select().from(emailDrop).where(eq(emailDrop.id, 'news'))).toMatchObject([{ sentByUserId: null }]);
  expect(everything()).not.toContain(id);
  expect(everything()).not.toContain('ada@example.com');
});

it('changes nothing when it fails', async () => {
  const { ada, id } = await meetAda();
  db.sqlite.exec("create trigger broken before delete on user begin select raise(abort, 'disk trouble'); end");
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
  expect((await ada.call(me, 'DELETE', '/api/me', { as: id })).status).toBe(500);
  quiet.mockRestore();
  expect(await db.client.select().from(emailDrop)).toMatchObject([{ sentByUserId: id }]);
  expect(await db.client.select().from(verification)).toHaveLength(1);
  expect(await ada.whoami()).toBe('ada@example.com');
});

// The page was open when somebody else signed in in another tab.
it('only deletes the account that the page was showing', async () => {
  const bob = browser(db);
  await bob.signUp('bob@example.com', 'correcthorse1');
  const { ada } = await meetAda();
  expect((await ada.call(me, 'DELETE', '/api/me', { as: await bob.id() })).status).toBe(412);
  expect((await ada.call(me, 'DELETE', '/api/me')).status).toBe(400);
  expect(await db.client.select().from(user)).toHaveLength(2);
});
