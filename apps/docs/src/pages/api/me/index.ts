import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { emailDrop, user, verification } from '../../../server/schema';
import { requireSession, requireCsrf, jsonError } from '../../../server/middleware';
import { checkRateLimit } from '../../../server/ratelimit';
import { getEnv } from '../../../server/env';

export const prerender = false;

export const DELETE: APIRoute = async ({ request }) => {
  const env = getEnv();
  const csrf = requireCsrf(request);
  if (csrf) return csrf;

  const ctx = await requireSession(request, env);
  if ('error' in ctx) return ctx.error;
  const { session, db, auth } = ctx;

  const rl = await checkRateLimit(db, `me:delete:${session.user.id}`, 3);
  if (!rl.allowed) {
    return jsonError(429, 'rate_limited', 'Too many delete attempts; wait a minute.');
  }

  const { id } = session.user;
  // A newsletter stays, without the name of whoever sent it.
  await db.update(emailDrop).set({ sentByUserId: null }).where(eq(emailDrop.sentByUserId, id));
  // Reset links have no foreign key.
  await db.delete(verification).where(eq(verification.value, id));
  // Every other table that names a user lets go of its rows along with the user.
  await db.delete(user).where(eq(user.id, id));

  // Sign out via Better Auth (clears session cookie + DB row).
  try {
    await auth.api.signOut({ headers: request.headers });
  } catch (e) {
    // Cookie-clear belt-and-suspenders still sets via response header below.
    // Logged so silent half-delete patterns are detectable in tail logs.
    console.error('[me] signOut after delete failed:', e);
  }

  const headers = new Headers();
  // Belt-and-suspenders cookie clear in case Better Auth's signOut path failed.
  // Clear both production and local-dev names.
  headers.append(
    'Set-Cookie',
    '__Secure-tinker.session_token=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax',
  );
  headers.append(
    'Set-Cookie',
    'tinker.session_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax',
  );

  return new Response(null, {
    status: 204,
    headers,
  });
};

export const GET: APIRoute = async () => jsonError(405, 'method_not_allowed', 'Use DELETE');
