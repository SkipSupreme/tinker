import { afterEach, describe, expect, it, vi } from 'vitest';
import { authRequest } from './auth-request';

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
    [429, '', /Wait a minute/],
  ])('explains %i %s', async (status, code, says) => {
    reply(status, { code, message: 'internal words' });
    expect(await authRequest('/x')).toMatchObject({ ok: false, says: expect.stringMatching(says) });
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
