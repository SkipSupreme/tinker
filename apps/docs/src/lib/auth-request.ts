/** Talks to Better Auth, and turns what goes wrong into something worth reading. */
import { checkSession } from './auth-state';

export type Box = 'email' | 'password' | 'current-password';
export interface Problem {
  ok: false;
  code: string;
  says: string;
  /** The boxes it's about. */
  boxes: readonly Box[];
}
export type AuthResult = { ok: true } | Problem;

export const SHORTEST_PASSWORD = 8;
const [taken, notAnEmail] = ['There is already an account with that email.', "That doesn't look like an email address."];
const SAYS: Record<string, [says: string, ...boxes: Box[]]> = {
  INVALID_EMAIL_OR_PASSWORD: ["That email and password don't go together.", 'password', 'email'],
  USER_ALREADY_EXISTS: [taken, 'email'],
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: [taken, 'email'],
  INVALID_EMAIL: [notAnEmail, 'email'],
  // A browser lets "jane@gmail" through. The email is the only thing we send that can fail this way.
  VALIDATION_ERROR: [notAnEmail, 'email'],
  INVALID_PASSWORD: ["That isn't your current password.", 'current-password'],
  PASSWORD_TOO_SHORT: [`Use at least ${SHORTEST_PASSWORD} characters.`, 'password'],
  PASSWORD_TOO_LONG: ['That is too long. The limit is 128 characters.', 'password'],
  INVALID_TOKEN: ['That link has expired, or it was already used.'],
  UNAUTHORIZED: ["You've been signed out. Sign in again first."],
  NO_EMAIL: ['Type your email address first.', 'email'],
  NO_PASSWORD: ['Type your password first.', 'password'],
  NO_CURRENT_PASSWORD: ['Type your current password first.', 'current-password'],
  NO_COOKIE: ["Your browser isn't keeping you signed in. Allow cookies for this site, then try again."],
  OFFLINE: ["Can't reach Tinker. Check your connection and try again."],
  SLOW_DOWN: ['Too many tries. Wait a minute and try again.'],
};
export function problemOf(code: string): Problem {
  const [says, ...boxes] = SAYS[code] ?? ['Something went wrong on our side. Try again in a moment.'];
  return { ok: false, code, says, boxes };
}

/** What is wrong with a form before it goes anywhere. The browser's own bubbles cover the boxes, so we say it. */
export function problemIn(form: HTMLFormElement): Problem | null {
  for (const box of form.querySelectorAll<HTMLInputElement>('input[required]')) {
    const { valueMissing, typeMismatch } = box.validity;
    if (typeMismatch) return problemOf('INVALID_EMAIL');
    if (valueMissing) return problemOf(box.type === 'email' ? 'NO_EMAIL' : box.id === 'current-password' ? 'NO_CURRENT_PASSWORD' : 'NO_PASSWORD');
    if (box.autocomplete === 'new-password' && box.value.length < SHORTEST_PASSWORD) return problemOf('PASSWORD_TOO_SHORT');
  }
  return null;
}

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
    return problemOf('OFFLINE');
  }
  if (res.ok) return { ok: true };
  if (res.status === 429) return problemOf('SLOW_DOWN');
  const { code = '' } = (await res.json().catch(() => ({}))) as { code?: string };
  // Signed out somewhere else. The page finds out, and goes to the sign-in form.
  if (code === 'UNAUTHORIZED') void checkSession();
  if (!SAYS[code]) console.error('[auth]', path, res.status, code);
  return problemOf(code);
}
