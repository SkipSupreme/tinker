import { afterEach, describe, expect, it, vi } from 'vitest';
import { authRequest } from './auth-request';

const checkSession = vi.hoisted(() => vi.fn());
vi.mock('./auth-state', () => ({ checkSession }));

afterEach(() => vi.unstubAllGlobals());
const reply = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));

describe('authRequest', () => {
  it('is ok when the server is', async () => {
    reply(200, {});
    expect(await authRequest('/sign-in/email')).toEqual({ ok: true });
  });

  it.each([
    [422, 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL', /already an account/],
    [401, 'INVALID_EMAIL_OR_PASSWORD', /don't go together/],
    [400, 'PASSWORD_TOO_SHORT', /at least 8/],
    [400, 'INVALID_TOKEN', /expired/],
    // jane@gmail
    [400, 'VALIDATION_ERROR', /look like an email address/],
    [429, '', /Wait a minute/],
  ])('explains %i %s', async (status, code, says) => {
    reply(status, { code, message: 'internal words' });
    expect(await authRequest('/x')).toMatchObject({ ok: false, says: expect.stringMatching(says) });
  });

  it('says which boxes it is about', async () => {
    reply(401, { code: 'INVALID_EMAIL_OR_PASSWORD' });
    expect(await authRequest('/sign-in/email')).toMatchObject({ boxes: ['password', 'email'] });
    reply(400, { code: 'INVALID_PASSWORD' });
    expect(await authRequest('/change-password')).toMatchObject({ boxes: ['current-password'] });
  });

  it('looks who is signed in when the server says that nobody is', async () => {
    reply(401, { code: 'UNAUTHORIZED' });
    expect(await authRequest('/change-password')).toMatchObject({ ok: false, says: expect.stringMatching(/signed out/) });
    expect(checkSession).toHaveBeenCalledOnce();
  });

  it('never repeats a message it does not know', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    reply(500, { code: 'WEIRD', message: 'SELECT * FROM user' });
    const result = await authRequest('/x');
    expect(result).toMatchObject({ ok: false, says: expect.not.stringContaining('SELECT') });
  });

  it('says so when the network is down', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    expect(await authRequest('/x')).toMatchObject({ code: 'OFFLINE' });
  });
});
