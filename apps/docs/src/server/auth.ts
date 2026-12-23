import { waitUntil } from 'cloudflare:workers';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createAuthMiddleware, isAPIError } from 'better-auth/api';
import { and, eq, like, lt, notExists } from 'drizzle-orm';
import { shortName } from '../lib/name';
import { getDb, reason } from './db';
import { sendPasswordReset } from './email';
import * as schema from './schema';

export interface AuthEnv {
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
  PUBLIC_SITE_URL: string;
  /** Can be missing, but has to be passed on. Left out by mistake, reset emails fail without a word. */
  RESEND_API_KEY: string | undefined;
}

/** How long a reset link works. */
const RESET_LINK_SECONDS = 60 * 60;

export type Auth = ReturnType<typeof createAuth>;

/**
 * Email and password, and nothing else. The only email it ever sends is the one
 * with a password reset link in it. Sessions last 30 days from the last visit.
 */
export function createAuth(env: AuthEnv) {
  if (!env.BETTER_AUTH_SECRET) {
    throw new Error('BETTER_AUTH_SECRET is required');
  }
  if (!env.PUBLIC_SITE_URL) {
    throw new Error('PUBLIC_SITE_URL is required');
  }

  const db = getDb(env.DB);
  const isHttps = env.PUBLIC_SITE_URL.startsWith('https://');
  /** Links sent before a password changed would let whoever holds them change it again. */
  const forgetResetLinks = async (userId: string) => {
    const { identifier, value } = schema.verification;
    await db.delete(schema.verification).where(and(eq(value, userId), like(identifier, 'reset-password:%')));
  };

  /**
   * Better Auth makes the account and its password one after the other, and D1 can stop
   * in between. Then the address is taken by somebody who can never sign in.
   */
  const forgetHalfAccounts = async (email: string) => {
    const { user, account } = schema;
    const aMinuteAgo = new Date(Date.now() - 60_000);
    const passwords = db.select({ id: account.id }).from(account).where(eq(account.userId, user.id));
    await db.delete(user).where(and(eq(user.email, email.toLowerCase()), lt(user.createdAt, aMinuteAgo), notExists(passwords)));
  };

  return betterAuth({
    // Pass `schema` so Better Auth can resolve custom model names (in particular
    // `rate_limit`). Drizzle already knows the full schema map via getDb(), but
    // the dev-mode Vite transform path doesn't always expose it to the adapter,
    // which makes /api/auth/* return 500 on every request. Explicit wins.
    database: drizzleAdapter(db, { provider: 'sqlite', schema }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.PUBLIC_SITE_URL,
    trustedOrigins: [env.PUBLIC_SITE_URL],
    // Its own logging prints whole queries, with the email and the password hash in them.
    logger: { log: (level, message, ...rest) => console[level]('[auth]', reason(message), ...rest.map(reason)) },
    onAPIError: {
      onError: (e) => {
        // A wrong password is for the page to say.
        if (!isAPIError(e) || e.statusCode >= 500) console.error('[auth]', reason(e));
      },
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      minPasswordLength: 8,
      resetPasswordTokenExpiresIn: RESET_LINK_SECONDS,
      // Whoever knew the old password is signed out too.
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        const link = new URL('/auth', env.PUBLIC_SITE_URL);
        link.search = new URLSearchParams({ mode: 'reset', token }).toString();
        try {
          await sendPasswordReset(env.RESEND_API_KEY ?? '', user.email, link.href);
        } catch (e) {
          // The page can't mention it, because that would say the account exists.
          console.error('[auth] reset email failed:', reason(e));
        }
      },
      onPasswordReset: ({ user }) => forgetResetLinks(user.id),
    },
    hooks: {
      before: createAuthMiddleware(async ({ path, body }) => {
        if (path === '/sign-up/email' && typeof body?.email === 'string') await forgetHalfAccounts(body.email);
      }),
    },
    databaseHooks: {
      // It would keep a whole book.
      user: {
        create: { before: async (user) => ({ data: { ...user, name: shortName(user.name) } }) },
        update: { before: async (user) => ({ data: typeof user.name === 'string' ? { ...user, name: shortName(user.name) } : user }) },
      },
      // Runs when someone changes their password while signed in.
      account: { update: { after: async ({ userId }) => void (userId && (await forgetResetLinks(userId))) } },
    },
    advanced: {
      // Mail goes out after the answer does. Waiting for it would take longer for
      // an address that has an account, and that can be timed.
      backgroundTasks: { handler: waitUntil },
      // Just 'tinker': Better Auth auto-prepends '__Secure-' when
      // useSecureCookies is on (HTTPS), so a '__Secure-' here would double it
      // into '__Secure-__Secure-tinker.session_token'.
      cookiePrefix: 'tinker',
      useSecureCookies: isHttps,
      defaultCookieAttributes: {
        sameSite: 'lax',
        secure: isHttps,
        httpOnly: true,
      },
      // Cloudflare puts the visitor's address in `cf-connecting-ip`. Without one of
      // these, Better Auth counts everybody together, and a few strangers with wrong
      // passwords would lock out the whole site.
      ipAddress: {
        ipAddressHeaders: ['cf-connecting-ip', 'x-forwarded-for'],
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    user: {
      additionalFields: {
        role: { type: 'string', defaultValue: 'user', input: false },
      },
    },
    // Counted in D1, because each Cloudflare isolate has its own memory.
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 60,
      customRules: {
        // A whole class shares one address, and signs up in the same minute.
        '/sign-in/email': { window: 60, max: 30 },
        '/sign-up/email': { window: 60, max: 30 },
        '/request-password-reset': { window: 60, max: 3 },
        '/reset-password': { window: 60, max: 5 },
        '/change-password': { window: 60, max: 5 },
        // Every page asks this. Counting it signed whole classrooms out at once.
        '/get-session': false,
      },
    },
  });
}

export type SessionContext = {
  user: {
    id: string;
    email: string;
    name?: string | null;
    image?: string | null;
    role?: string;
    emailVerified?: boolean;
  };
  session: {
    id: string;
    userId: string;
    expiresAt: Date;
  };
};

/**
 * Who a request comes from. It never makes the session last longer. That takes a
 * new cookie as well, which only /api/auth/get-session sends, and every page asks
 * that one itself.
 */
export async function getSession(
  auth: Auth,
  headers: Headers,
): Promise<SessionContext | null> {
  const result = await auth.api.getSession({ headers, query: { disableRefresh: true } });
  if (!result || !result.user || !result.session) return null;
  return result as unknown as SessionContext;
}
