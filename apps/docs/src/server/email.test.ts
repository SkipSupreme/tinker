import { readFileSync } from 'node:fs';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { COLORS } from './email-templates';
import { canSendEmail, forgetCanSendEmail, sendDropEmail, sendPasswordReset, signUnsubscribeToken, verifyUnsubscribeToken } from './email';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: 'msg_123' }), { status: 200 }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

describe('sendDropEmail', () => {
  it('includes List-Unsubscribe headers', async () => {
    await sendDropEmail('re_test', 'a@b.co', 'New module', '<p>hi</p>', 'https://x/unsub?token=t', 'drop-1/ada');
    const [, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(init.body as string);
    // Resend sends it once, however often we ask.
    expect(init.headers['Idempotency-Key']).toBe('drop-1/ada');
    expect(body.headers['List-Unsubscribe']).toBe('<https://x/unsub?token=t>');
    expect(body.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
  });
});

describe('sendPasswordReset', () => {
  it('sends the link as HTML and as plain text', async () => {
    const link = 'https://learntinker.com/auth?mode=reset&token=abc';
    await sendPasswordReset('re_test', 'a@b.co', link);
    const [url, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(init.body as string);
    expect(url).toBe('https://api.resend.com/emails');
    expect(body.to).toEqual(['a@b.co']);
    expect(body.text).toContain(link);
    expect(body.html).toContain('href="https://learntinker.com/auth?mode=reset&amp;token=abc"');
  });
});

describe('canSendEmail', () => {
  beforeEach(forgetCanSendEmail);
  const domains = (data: unknown, status = 200) => fetchMock.mockImplementation(async () => new Response(JSON.stringify({ data }), { status }));

  it.each([
    ['our domain is verified', [{ name: 'learntinker.com', status: 'verified' }], 200, true],
    ['our domain is still waiting for DNS', [{ name: 'learntinker.com', status: 'pending' }], 200, false],
    ['only another domain is verified', [{ name: 'example.com', status: 'verified' }], 200, false],
    ['the key is refused', [], 401, false],
  ])('when %s', async (_name, data, status, expected) => {
    domains(data, status);
    expect(await canSendEmail('re_test')).toBe(expected);
  });

  it('is false without a key, and when Resend cannot be reached', async () => {
    expect(await canSendEmail(undefined)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockRejectedValue(new TypeError('network'));
    expect(await canSendEmail('re_test')).toBe(false);
  });

  it('asks again after five minutes while the answer is no, and hourly once it is yes', async () => {
    domains([]);
    await canSendEmail('re_test', 0);
    await canSendEmail('re_test', 4 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    domains([{ name: 'learntinker.com', status: 'verified' }]);
    expect(await canSendEmail('re_test', 5 * 60_000)).toBe(true);
    await canSendEmail('re_test', 64 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('unsubscribe token', () => {
  it('round-trips a valid token', async () => {
    const tok = await signUnsubscribeToken('user-123', 'secret');
    expect(await verifyUnsubscribeToken(tok, 'secret')).toBe('user-123');
  });

  it('rejects a token signed with a different secret', async () => {
    const tok = await signUnsubscribeToken('user-123', 'secret');
    expect(await verifyUnsubscribeToken(tok, 'other')).toBeNull();
  });

  it('rejects malformed tokens', async () => {
    expect(await verifyUnsubscribeToken('garbage', 'secret')).toBeNull();
    expect(await verifyUnsubscribeToken('', 'secret')).toBeNull();
    expect(await verifyUnsubscribeToken('.justsig', 'secret')).toBeNull();
  });

  it('rejects a tampered userId', async () => {
    const tok = await signUnsubscribeToken('user-123', 'secret');
    const [, ts, sig] = tok.split('.');
    expect(await verifyUnsubscribeToken(`user-456.${ts}.${sig}`, 'secret')).toBeNull();
  });
});

it('uses the colors of the site', () => {
  const css = readFileSync(new URL('../styles/global.css', import.meta.url), 'utf8');
  // The light values come first in the file.
  const light = (name: string) => new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(css)?.[1].toLowerCase();
  expect(Object.fromEntries(Object.keys(COLORS).map((name) => [name, light(name)]))).toEqual(COLORS);
});
