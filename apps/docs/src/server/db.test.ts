import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeTestDb, type TestDb } from '../../tests/support/d1';
import { getDb, isDuplicate, reason } from './db';
import { note, user } from './schema';

describe('getDb', () => {
  it('throws if binding is missing', () => {
    expect(() => getDb(undefined as unknown as D1Database)).toThrow(/D1 binding/);
  });
});

describe('errors', () => {
  let db: TestDb;
  beforeEach(() => void (db = makeTestDb()));
  afterEach(() => db.close());
  const failed = (run: Promise<unknown>): Promise<unknown> => run.then(() => 'it worked', (e: unknown) => e);
  const ada = { id: 'ada', email: 'ada@example.com', createdAt: new Date(), updatedAt: new Date() };

  // The driver wraps errors, but not the ones from a batch.
  it.each(['alone', 'in a batch'])('knows a duplicate %s', async (how) => {
    await db.client.insert(user).values(ada);
    const again = db.client.insert(user).values(ada);
    const e = await failed(how === 'alone' ? again.run() : db.client.batch([again]));
    expect(e).toBeInstanceOf(Error);
    expect(isDuplicate(e)).toBe(true);
    expect(isDuplicate(new Error('no such table: user'))).toBe(false);
  });

  it('says what went wrong without the words somebody wrote', async () => {
    const e = await failed(db.client.insert(note).values({ userId: 'nobody', lessonSlug: 'a', body: 'my secret', updatedAt: new Date() }).run());
    expect(String(e)).toContain('my secret');
    expect(reason(e)).toContain('FOREIGN KEY constraint failed');
    expect(reason(e)).not.toContain('my secret');
    expect(reason(String(e))).not.toContain('my secret');
    expect(reason(await failed(db.client.select().from(user).where(eq(user.id, 'x')).run()))).toBe('it worked');
  });
});
