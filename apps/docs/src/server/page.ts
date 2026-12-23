/** For pages that need an account. */
import type { AstroGlobal } from 'astro';
import { authLink } from '../lib/return-path';
import { createAuth, getSession, type SessionContext } from './auth';
import { getDb, type DB } from './db';
import { getEnv } from './env';

export interface SignedInPage {
  env: Env;
  db: DB;
  user: SessionContext['user'];
}

/** Sends anyone who is not signed in to do that, and brings them back afterwards. */
export async function openPage(astro: AstroGlobal): Promise<SignedInPage | { signIn: Response }> {
  const env = getEnv();
  const session = await getSession(createAuth(env), astro.request.headers);
  if (session) return { env, db: getDb(env.DB), user: session.user };
  return { signIn: astro.redirect(authLink('signin', astro.url.pathname + astro.url.search)) };
}
