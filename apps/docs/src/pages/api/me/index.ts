import type { APIRoute } from 'astro';
import { eq, inArray, sql } from 'drizzle-orm';
import { ACCOUNT_HEADER } from '../../../lib/course-id';
import { reason } from '../../../server/db';
import { getEnv } from '../../../server/env';
import { withApiErrors } from '../../../server/lesson-slugs';
import { jsonError, requireCsrf, requireSession } from '../../../server/middleware';
import { checkRateLimit } from '../../../server/ratelimit';
import { emailDrop, rateLimit, user, verification } from '../../../server/schema';

export const prerender = false;

/** Deletes the account the page was showing, all of it or none of it. */
export const DELETE: APIRoute = async ({ request }) => {
  const env = getEnv();
  const csrf = requireCsrf(request);
  if (csrf) return csrf;

  const ctx = await requireSession(request, env);
  if ('error' in ctx) return ctx.error;
  const { session, db, auth } = ctx;
  const { id, email } = session.user;
  // requireSession has checked that it's the right one.
  if (!request.headers.has(ACCOUNT_HEADER)) return jsonError(400, 'bad_request', 'Which account?');

  const rl = await checkRateLimit(db, `me:delete:${id}`, 3);
  if (!rl.allowed) return jsonError(429, 'rate_limited', 'Too many delete attempts; wait a minute.');

  return withApiErrors('me/delete', id, async () => {
    await db.batch([
      // A newsletter stays, without the name of whoever sent it.
      db.update(emailDrop).set({ sentByUserId: null }).where(eq(emailDrop.sentByUserId, id)),
      // Reset links and the counts of the rate limiter have no foreign key.
      db.delete(verification).where(inArray(verification.value, [id, email])),
      db.delete(rateLimit).where(sql`substr(${rateLimit.key}, ${-id.length - 1}) = ${`:${id}`}`),
      // Every other table that names a user lets go of its rows along with the user.
      db.delete(user).where(eq(user.id, id)),
    ]);

    // The session went with the user, so this is only for the cookies. If it
    // fails, the two below still clear the one that counts, in production and here.
    const out = await auth.api.signOut({ headers: request.headers, asResponse: true }).catch((e) => void console.error('[me] signing out after a delete failed:', reason(e)));
    const headers = new Headers();
    for (const cookie of out?.headers.getSetCookie() ?? []) headers.append('Set-Cookie', cookie);
    headers.append('Set-Cookie', '__Secure-tinker.session_token=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax');
    headers.append('Set-Cookie', 'tinker.session_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
    return new Response(null, { status: 204, headers });
  });
};
