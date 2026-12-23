import { eq } from 'drizzle-orm';
import { user as userTbl } from './schema';
import { createAuth, getSession, type AuthEnv } from './auth';
import { getDb } from './db';

export async function requireAdmin(
  request: Request,
  env: AuthEnv,
): Promise<
  | { ok: true; userId: string; email: string; db: ReturnType<typeof getDb> }
  | { ok: false; response: Response }
> {
  const auth = createAuth(env);
  const session = await getSession(auth, request.headers);
  if (!session) {
    return { ok: false, response: notFound() };
  }
  const db = getDb(env.DB);
  const u = await db.select().from(userTbl).where(eq(userTbl.id, session.user.id)).get();
  if (!u || u.role !== 'admin') {
    return { ok: false, response: notFound() };
  }
  return { ok: true, userId: u.id, email: u.email, db };
}

/** To anybody else these pages don't exist. Without a body, Astro puts the site's own 404 page there. */
const notFound = () => new Response(null, { status: 404 });
