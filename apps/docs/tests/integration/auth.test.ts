import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as state from '../../src/pages/api/me/state';
import { user as userTbl } from '../../src/server/schema';
import { browser } from '../support/auth';
import { makeTestDb, type TestDb } from '../support/d1';

const sent = vi.hoisted(() => [] as { key: string; to: string; link: string }[]);
vi.mock('../../src/server/email', () => ({
  sendPasswordReset: async (key: string, to: string, link: string) => void sent.push({ key, to, link }),
}));

const [EMAIL, OLD, NEW] = ['ada@example.com', 'correcthorse1', 'batterystaple2'];
let db: TestDb;

beforeEach(() => {
  db = makeTestDb();
  sent.length = 0;
});
afterEach(() => {
  db.close();
  vi.useRealTimers();
});

describe('accounts', () => {
  it('signs someone in the moment they sign up, as an ordinary user', async () => {
    const ada = browser(db);
    expect((await ada.signUp(EMAIL, OLD)).status).toBe(200);
    expect(await ada.whoami()).toBe(EMAIL);
    expect(await db.client.select().from(userTbl)).toMatchObject([{ email: EMAIL, role: 'user' }]);
  });

  it('signs in with the right password only, and signs out again', async () => {
    await browser(db).signUp(EMAIL, OLD);
    const ada = browser(db);
    expect((await ada.signIn(EMAIL, NEW)).status).toBe(401);
    expect(await ada.whoami()).toBeNull();
    expect((await ada.signIn(EMAIL, OLD)).status).toBe(200);
    expect(await ada.whoami()).toBe(EMAIL);
    await ada.post('/sign-out');
    expect(await ada.whoami()).toBeNull();
  });

  it('refuses a second account on the same address, and a password under 8 characters', async () => {
    await browser(db).signUp(EMAIL, OLD);
    expect((await browser(db).signUp(EMAIL, NEW)).ok).toBe(false);
    expect((await browser(db).signUp('b@example.com', 'short12')).ok).toBe(false);
    expect(await db.client.select().from(userTbl)).toHaveLength(1);
  });

  it('gives an address back when the account on it never got a password', async () => {
    const add = (id: string, email: string, createdAt: Date) => db.client.insert(userTbl).values({ id, email, createdAt, updatedAt: createdAt });
    const [now, before] = [new Date(), new Date(Date.now() - 120_000)];
    // D1 went away in the middle of these, and one of them may still be going on.
    await add('half', EMAIL, before);
    await add('right-now', 'bob@example.com', now);
    expect((await browser(db).signUp('Bob@example.com', OLD)).ok).toBe(false);
    const ada = browser(db);
    expect((await ada.signUp('Ada@example.com', OLD)).status).toBe(200);
    expect(await ada.whoami()).toBe(EMAIL);
    expect((await db.client.select().from(userTbl)).map((u) => u.id)).not.toContain('half');
  });

  it('keeps a name to the length of its box', async () => {
    const ada = browser(db);
    const long = '🦦'.repeat(500);
    await ada.post('/sign-up/email', { email: EMAIL, password: OLD, name: `  ${long}` });
    const name = async () => (await db.client.select().from(userTbl))[0].name;
    expect(await name()).toBe('🦦'.repeat(80));
    expect((await ada.post('/update-user', { name: 'Ada '.repeat(500) })).status).toBe(200);
    expect(await name()).toBe('Ada '.repeat(20).trim());
  });

  it('changes a password when the old one is right, and signs the other devices out', async () => {
    const [laptop, phone] = [browser(db), browser(db)];
    await laptop.signUp(EMAIL, OLD);
    await phone.signIn(EMAIL, OLD);
    expect((await laptop.post('/change-password', { currentPassword: NEW, newPassword: NEW, revokeOtherSessions: true })).ok).toBe(false);
    expect((await laptop.post('/change-password', { currentPassword: OLD, newPassword: NEW, revokeOtherSessions: true })).status).toBe(200);
    expect(await laptop.whoami()).toBe(EMAIL);
    expect(await phone.whoami()).toBeNull();
    expect((await phone.signIn(EMAIL, NEW)).status).toBe(200);
  });
});

describe('sessions', () => {
  // The server can't send a cookie along with every page, so it used to renew one half of a session and lose the other.
  it('lasts 30 days from the last visit, whichever page that was', async () => {
    const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n));
    vi.useFakeTimers({ toFake: ['Date'], now: day(0) });
    const ada = browser(db);
    await ada.signUp(EMAIL, OLD);
    vi.setSystemTime(day(20));
    expect((await ada.call(state, 'GET', '/api/me/state')).status).toBe(200);
    expect(await ada.whoami()).toBe(EMAIL);
    vi.setSystemTime(day(45));
    expect(await ada.whoami()).toBe(EMAIL);
    vi.setSystemTime(day(76));
    expect(await ada.whoami()).toBeNull();
  });

  it('never logs an email address or a password when the database is in trouble', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    const ada = browser(db);
    db.sqlite.exec("create trigger broken before insert on user begin select raise(abort, 'disk trouble'); end");
    expect((await ada.signUp(EMAIL, OLD)).status).toBeGreaterThanOrEqual(400);
    const log = JSON.stringify(said.mock.calls);
    said.mockRestore();
    expect(log).toContain('disk trouble');
    expect(log).not.toContain(EMAIL);
    expect(log).not.toContain(OLD);
  });
});

describe('forgotten passwords', () => {
  const tokenIn = (link: string) => new URL(link).searchParams.get('token')!;

  it('emails a link to our own page, and that link sets a new password once', async () => {
    const [ada, thief] = [browser(db), browser(db)];
    await ada.signUp(EMAIL, OLD);
    await thief.signIn(EMAIL, OLD);
    await ada.post('/request-password-reset', { email: EMAIL });
    expect(sent).toMatchObject([{ key: 're_test', to: EMAIL }]);
    expect(sent[0].link).toMatch(/^http:\/\/localhost\/auth\?mode=reset&token=./);

    const token = tokenIn(sent[0].link);
    expect((await ada.post('/reset-password', { token, newPassword: NEW })).status).toBe(200);
    expect(await thief.whoami()).toBeNull();
    expect((await browser(db).signIn(EMAIL, OLD)).status).toBe(401);
    expect((await browser(db).signIn(EMAIL, NEW)).status).toBe(200);
    expect((await ada.post('/reset-password', { token, newPassword: OLD })).ok).toBe(false);
  });

  it.each([
    ['resetting it', (ada: ReturnType<typeof browser>) => ada.post('/reset-password', { token: tokenIn(sent[1].link), newPassword: NEW })],
    ['changing it', (ada: ReturnType<typeof browser>) => ada.post('/change-password', { currentPassword: OLD, newPassword: NEW })],
  ])('turns off every link sent before, when a password is new from %s', async (_how, renew) => {
    const ada = browser(db);
    await ada.signUp(EMAIL, OLD);
    for (let i = 0; i < 2; i++) await ada.post('/request-password-reset', { email: EMAIL });
    expect((await renew(ada)).status).toBe(200);
    expect((await ada.post('/reset-password', { token: tokenIn(sent[0].link), newPassword: 'mallory-was-here' })).ok).toBe(false);
    expect((await browser(db).signIn(EMAIL, NEW)).status).toBe(200);
  });

  it('gives the same answer for an address nobody has', async () => {
    const ada = browser(db);
    await ada.signUp(EMAIL, OLD);
    const [known, unknown] = [await ada.post('/request-password-reset', { email: EMAIL }), await ada.post('/request-password-reset', { email: 'nobody@example.com' })];
    expect(unknown.status).toBe(known.status);
    expect(await unknown.json()).toEqual(await known.json());
    expect(sent.map((s) => s.to)).toEqual([EMAIL]);
  });

  it('stops working after an hour', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-01-01T12:00:00Z') });
    const ada = browser(db);
    await ada.signUp(EMAIL, OLD);
    await ada.post('/request-password-reset', { email: EMAIL });
    vi.setSystemTime(new Date('2026-01-01T13:01:00Z'));
    expect((await ada.post('/reset-password', { token: tokenIn(sent[0].link), newPassword: NEW })).ok).toBe(false);
    expect((await ada.signIn(EMAIL, OLD)).status).toBe(200);
  });
});
