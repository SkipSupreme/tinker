import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { checkRateLimit } from './ratelimit';
import { makeTestDb, type TestDb } from '../../tests/support/d1';

let db: TestDb;
beforeEach(() => {
  db = makeTestDb();
});
afterEach(() => {
  db.close();
});

describe('checkRateLimit', () => {
  it('allows up to limit then blocks', async () => {
    for (let i = 0; i < 3; i++) {
      const r = await checkRateLimit(db.client, 'k', 3);
      expect(r.allowed).toBe(true);
    }
    const r = await checkRateLimit(db.client, 'k', 3);
    expect(r.allowed).toBe(false);
  });

  it('starts over after a minute without a call', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: 0 });
    await checkRateLimit(db.client, 'k', 1);
    vi.setSystemTime(61_000);
    const r = await checkRateLimit(db.client, 'k', 1);
    vi.useRealTimers();
    expect(r.allowed).toBe(true);
  });

  it('isolates limiters by key', async () => {
    await checkRateLimit(db.client, 'a', 1);
    const aBlocked = await checkRateLimit(db.client, 'a', 1);
    expect(aBlocked.allowed).toBe(false);
    const bAllowed = await checkRateLimit(db.client, 'b', 1);
    expect(bAllowed.allowed).toBe(true);
  });
});
