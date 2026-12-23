/** Talks to Better Auth, and turns what goes wrong into something worth reading. */

const SAYS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password don't go together.",
  USER_ALREADY_EXISTS: 'There is already an account with that email.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'There is already an account with that email.',
  INVALID_EMAIL: "That doesn't look like an email address.",
  INVALID_PASSWORD: "That isn't your current password.",
  PASSWORD_TOO_SHORT: 'Use at least 8 characters.',
  PASSWORD_TOO_LONG: 'That is too long. The limit is 128 characters.',
  INVALID_TOKEN: 'That link has expired, or it was already used.',
  SESSION_NOT_FRESH: 'It has been a while. Sign out, sign back in, and try again.',
};

export type AuthResult = { ok: true } | { ok: false; code: string; says: string };

export async function authRequest(path: string, body: Record<string, unknown> = {}): Promise<AuthResult> {
  let res: Response;
  try {
    res = await fetch(`/api/auth${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, code: 'OFFLINE', says: "Can't reach Tinker. Check your connection and try again." };
  }
  if (res.ok) return { ok: true };
  if (res.status === 429) return { ok: false, code: 'SLOW_DOWN', says: 'Too many tries. Wait a minute and try again.' };
  const { code = '' } = (await res.json().catch(() => ({}))) as { code?: string };
  if (!SAYS[code]) console.error('[auth]', path, res.status, code);
  return { ok: false, code, says: SAYS[code] ?? 'Something went wrong on our side. Try again in a moment.' };
}
