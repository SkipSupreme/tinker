import { ACCOUNT_HEADER } from '../lib/course-id';
import { createAuth, getSession, type AuthEnv, type SessionContext } from './auth';
import { getDb, type DB } from './db';

export interface SessionedContext {
  session: SessionContext;
  db: DB;
  env: AuthEnv;
  auth: ReturnType<typeof createAuth>;
}

export type RequireSessionResult =
  | SessionedContext
  | { error: Response };

/**
 * Who is signed in, or the answer to send if nobody is. A page can be open while
 * somebody else signs in in another tab. What it sends says whose it is, so one
 * learner's answers never end up in another's account.
 */
export async function requireSession(
  request: Request,
  env: AuthEnv,
): Promise<RequireSessionResult> {
  const auth = createAuth(env);
  const session = await getSession(auth, request.headers);
  if (!session) {
    return { error: jsonError(401, 'unauthorized', 'Sign in required') };
  }
  const meant = request.headers.get(ACCOUNT_HEADER);
  if (meant !== null && meant !== session.user.id) return { error: jsonError(412, 'other_account', 'Somebody else is signed in') };
  return { session, db: getDb(env.DB), env, auth };
}

/**
 * Refuses a request that another site made in the learner's name. Every API
 * route that changes something calls this. The session cookie is SameSite=Lax,
 * which already stops most of those, and this one stops the rest.
 */
export function requireCsrf(request: Request): Response | null {
  return requireSameOrigin(request, new URL(request.url).origin);
}

/**
 * The check itself. page.ts uses it for the forms on welcome.astro and me.astro.
 * Without an Origin or a Referer there is no telling, so the answer is no. GET
 * and HEAD change nothing, and browsers often send neither header with them.
 */
export function requireSameOrigin(request: Request, publicSiteUrl: string): Response | null {
  if (request.method === 'GET' || request.method === 'HEAD') return null;
  const expectedOrigin = new URL(publicSiteUrl).origin;
  const origin = request.headers.get('origin');
  if (origin) {
    if (origin !== expectedOrigin) {
      return jsonError(403, 'forbidden', 'Origin mismatch');
    }
    return null;
  }
  const referer = request.headers.get('referer');
  if (referer) {
    try {
      if (new URL(referer).origin === expectedOrigin) return null;
    } catch {
      // Not an address, so the answer is no.
    }
  }
  return jsonError(403, 'forbidden', 'Origin/Referer required for state-changing request');
}

// Authenticated JSON often carries PII (e.g. /api/me/state returns the user's
// email). no-store keeps it out of the browser disk cache and any heuristic
// intermediary cache; these are credentialed same-origin fetches that should
// never be reused.
const JSON_HEADERS = {
  'content-type': 'application/json',
  'cache-control': 'no-store',
} as const;

export function jsonError(status: number, code: string, message: string): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { ...JSON_HEADERS },
  });
}

export function jsonOk<T>(data: T, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS },
  });
}
