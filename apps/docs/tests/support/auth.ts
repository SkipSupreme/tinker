/** The site's own auth, exactly as src/server/auth.ts sets it up, on a test database. */
import { createAuth } from '../../src/server/auth';
import { asD1, type TestDb } from './d1';

export const SITE = 'http://localhost';

/** One browser: it keeps its cookies and always calls from the same address. */
export function browser(db: TestDb, headers: Record<string, string> = { 'cf-connecting-ip': '203.0.113.7' }) {
  const auth = createAuth({ DB: asD1(db), BETTER_AUTH_SECRET: 'a'.repeat(64), PUBLIC_SITE_URL: SITE, RESEND_API_KEY: 're_test' });
  const cookies = new Map<string, string>();

  async function send(method: 'GET' | 'POST', path: string, body?: object): Promise<Response> {
    const res = await auth.handler(
      new Request(`${SITE}/api/auth${path}`, {
        method,
        headers: {
          ...headers,
          origin: SITE,
          'content-type': 'application/json',
          cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; '),
        },
        body: body && JSON.stringify(body),
      }),
    );
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const at = pair.indexOf('=');
      const [name, value] = [pair.slice(0, at), pair.slice(at + 1)];
      if (value) cookies.set(name, value);
      else cookies.delete(name);
    }
    return res;
  }

  return {
    post: (path: string, body: object = {}) => send('POST', path, body),
    get: (path: string) => send('GET', path),
    signUp: (email: string, password: string) => send('POST', '/sign-up/email', { email, password, name: 'Ada' }),
    signIn: (email: string, password: string) => send('POST', '/sign-in/email', { email, password }),
    /** Who the server thinks this is. */
    whoami: async () => ((await (await send('GET', '/get-session')).json()) as { user: { email: string } } | null)?.user.email ?? null,
  };
}
