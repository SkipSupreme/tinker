import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rateLimit } from '../../src/server/schema';
import { browser } from '../support/auth';
import { makeTestDb, type TestDb } from '../support/d1';

vi.mock('../../src/server/email', () => ({ sendPasswordReset: async () => {} }));

let db: TestDb;
beforeEach(() => {
  db = makeTestDb();
});
afterEach(() => db.close());

/** The status of each of `times` calls in a row. */
async function repeat(times: number, call: () => Promise<Response>): Promise<number[]> {
  const statuses: number[] = [];
  for (let i = 0; i < times; i++) statuses.push((await call()).status);
  return statuses;
}

/** As if each visitor so far had made this many requests. A real one costs a password hash, which is slow on purpose. */
const pretend = (count: number) => db.client.update(rateLimit).set({ count });

describe('rate limits', () => {
  it('stops password guessing after thirty tries in a minute', async () => {
    const eve = browser(db);
    await browser(db, { 'cf-connecting-ip': '198.51.100.1' }).signUp('ada@example.com', 'correcthorse1');
    const guess = () => eve.signIn('ada@example.com', 'a wrong guess');
    await guess();
    await pretend(29);
    expect(await repeat(3, guess)).toEqual([401, 429, 429]);
  });

  it('lets a whole class behind one address sign up in the same minute, but not a flood', async () => {
    let n = 0;
    const join = () => browser(db).signUp(`pupil${n++}@example.com`, 'correcthorse1');
    expect(await repeat(2, join)).toEqual([200, 200]);
    await pretend(29);
    expect(await repeat(2, join)).toEqual([200, 429]);
  });

  it('stops floods of reset emails and guessed reset links', async () => {
    const eve = browser(db);
    expect(await repeat(4, () => eve.post('/request-password-reset', { email: 'ada@example.com' }))).toEqual([200, 200, 200, 429]);
    expect(await repeat(6, () => eve.post('/reset-password', { token: 'guess', newPassword: 'correcthorse1' }))).toEqual([400, 400, 400, 400, 400, 429]);
  });

  it('never limits the question every page asks, so a classroom on one address stays signed in', async () => {
    expect(new Set(await repeat(80, () => browser(db).get('/get-session')))).toEqual(new Set([200]));
  });

  it('counts each visitor by the address Cloudflare gives, not by a header they can write', async () => {
    const [eve, ada] = [browser(db, { 'cf-connecting-ip': '203.0.113.9', 'x-forwarded-for': '10.0.0.1' }), browser(db, { 'cf-connecting-ip': '198.51.100.1' })];
    await eve.signIn('ada@example.com', 'a wrong guess');
    await pretend(30);
    expect((await eve.signIn('ada@example.com', 'a wrong guess')).status).toBe(429);
    expect((await ada.signIn('ada@example.com', 'a wrong guess')).status).toBe(401);
    const keys = (await db.client.select().from(rateLimit)).map((r) => r.key);
    expect(keys.some((k) => k.includes('203.0.113.9'))).toBe(true);
    expect(keys.some((k) => k.includes('10.0.0.1') || k.includes('127.0.0.1'))).toBe(false);
  });
});
