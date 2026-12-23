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

  // Someone who writes notes for twenty minutes was cut off at the 121st save.
  it('starts over a minute after the first call, however many came after it', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: 0 });
    const allowed: boolean[] = [];
    for (let s = 0; s <= 600; s += 10) {
      vi.setSystemTime(s * 1000);
      allowed.push((await checkRateLimit(db.client, 'k', 6)).allowed);
    }
    vi.useRealTimers();
    expect(new Set(allowed)).toEqual(new Set([true]));
  });

  it('counts calls that come at the same moment', async () => {
    const calls = await Promise.all(Array.from({ length: 5 }, () => checkRateLimit(db.client, 'k', 3)));
    expect(calls.filter((c) => c.allowed)).toHaveLength(3);
  });

  it('isolates limiters by key', async () => {
    await checkRateLimit(db.client, 'a', 1);
    const aBlocked = await checkRateLimit(db.client, 'a', 1);
    expect(aBlocked.allowed).toBe(false);
    const bAllowed = await checkRateLimit(db.client, 'b', 1);
    expect(bAllowed.allowed).toBe(true);
  });
});
