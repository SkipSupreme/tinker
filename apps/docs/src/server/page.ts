/** For pages that need an account. */
import type { AstroGlobal } from 'astro';
import { authLink } from '../lib/return-path';
import { createAuth, getSession, type SessionContext } from './auth';
import { getDb, type DB } from './db';
import { getEnv } from './env';
import { requireSameOrigin } from './middleware';

export interface SignedInPage {
  env: Env;
  db: DB;
  user: SessionContext['user'];
}

/** Sends anyone who is not signed in to do that, and brings them back afterward. */
export async function openPage(astro: AstroGlobal): Promise<SignedInPage | { signIn: Response }> {
  const env = getEnv();
  const session = await getSession(createAuth(env), astro.request.headers);
  if (session) return { env, db: getDb(env.DB), user: session.user };
  return { signIn: astro.redirect(authLink('signin', astro.url.pathname + astro.url.search)) };
}

/**
 * What the form on a page like this has sent, or what to answer instead. It has a hidden
 * `account` field that says who the page was for. If somebody else has signed in since, they
 * get their own page, and their settings stay as they are.
 */
export async function readForm(astro: AstroGlobal, { env, user }: SignedInPage): Promise<FormData | Response> {
  const refused = requireSameOrigin(astro.request, env.PUBLIC_SITE_URL);
  if (refused) return refused;
  const form = await astro.request.formData();
  return form.get('account') === user.id ? form : astro.redirect(astro.url.pathname, 303);
}
