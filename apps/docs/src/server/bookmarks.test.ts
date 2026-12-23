import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { makeTestDb, migrate, migrations, type TestDb } from '../../tests/support/d1';
import { user as userTbl } from './schema';
import { createBookmark, deleteBookmark, listBookmarks } from './bookmarks';

let db: TestDb;
const USER = 'u-bookmark';
const OTHER = 'u-other';

beforeEach(async () => {
  db = makeTestDb();
  const now = new Date();
  await db.client.insert(userTbl).values([
    { id: USER, email: 'a@b.co', emailVerified: true, role: 'user', createdAt: now, updatedAt: now },
    { id: OTHER, email: 'c@d.co', emailVerified: true, role: 'user', createdAt: now, updatedAt: now },
  ]);
});
afterEach(() => db.close());

describe('createBookmark', () => {
  it('creates a bookmark', async () => {
    const r = await createBookmark(db.client, USER, 'derivative', null);
    expect(r.created).toBe(true);
    expect(r.id).toBeTruthy();
  });

  // SQLite takes every null for a different value, so a plain unique index lets them all in.
  it.each([null, '#section-1'])('saves a lesson once, however often it is asked to (%s)', async (anchor) => {
    const a = await createBookmark(db.client, USER, 'derivative', anchor);
    const b = await createBookmark(db.client, USER, 'derivative', anchor);
    expect(b).toEqual({ id: a.id, created: false });
    expect(await listBookmarks(db.client, USER)).toHaveLength(1);
  });

  it('saves it after all when another tab removes the old one in between', async () => {
    const { id: old } = await createBookmark(db.client, USER, 'derivative', null);
    // Removes it after the insert that found it there, and before the look at which one it is.
    db.sqlite.function('remove_it', () => 0);
    const client = new Proxy(db.client, {
      get(target, key) {
        if (key === 'select') db.sqlite.prepare('delete from bookmark where id = ?').run(old);
        return Reflect.get(target, key);
      },
    });
    const { id, created } = await createBookmark(client, USER, 'derivative', null);
    expect(created).toBe(true);
    expect((await listBookmarks(db.client, USER)).map((b) => b.id)).toEqual([id]);
  });

  it('clears out the doubles from before', () => {
    const old = new Database(':memory:');
    const files = migrations();
    const fix = files.findIndex((f) => f.startsWith('0007'));
    files.slice(0, fix).forEach((f) => migrate(old, f));
    old.prepare("insert into user (id, email, role, created_at, updated_at) values ('u', 'a@b.co', 'user', 0, 0)").run();
    const add = old.prepare("insert into bookmark (id, user_id, lesson_slug, anchor, created_at) values (?, 'u', ?, ?, ?)");
    add.run('first', 'a', null, 1);
    add.run('second', 'a', null, 2);
    add.run('other', 'b', null, 3);
    add.run('part', 'a', '#x', 4);
    migrate(old, files[fix]);
    expect(old.prepare('select id from bookmark order by created_at').pluck().all()).toEqual(['first', 'other', 'part']);
  });
});

describe('deleteBookmark', () => {
  it('deletes when owned by user', async () => {
    const a = await createBookmark(db.client, USER, 'derivative', null);
    const r = await deleteBookmark(db.client, USER, a.id);
    expect(r.deleted).toBe(true);
    const list = await listBookmarks(db.client, USER);
    expect(list).toHaveLength(0);
  });

  it('refuses to delete another user\'s bookmark (returns deleted:false)', async () => {
    const a = await createBookmark(db.client, USER, 'derivative', null);
    const r = await deleteBookmark(db.client, OTHER, a.id);
    expect(r.deleted).toBe(false);
    const list = await listBookmarks(db.client, USER);
    expect(list).toHaveLength(1); // still there
  });

  it('returns deleted:false for unknown id', async () => {
    const r = await deleteBookmark(db.client, USER, 'nope');
    expect(r.deleted).toBe(false);
  });
});

describe('listBookmarks', () => {
  it('returns user\'s bookmarks newest-first', async () => {
    await createBookmark(db.client, USER, 'a', null);
    await new Promise((r) => setTimeout(r, 5));
    await createBookmark(db.client, USER, 'b', null);
    const list = await listBookmarks(db.client, USER);
    expect(list).toHaveLength(2);
    expect(list[0].lessonSlug).toBe('b');
  });
});
