/** The site's own routes, on a test database. */
import type { APIContext, APIRoute } from 'astro';
import * as auth from '../../src/pages/api/auth/[...all]';
import { env } from './cloudflare-workers';
import { asD1, type TestDb } from './d1';

export const SITE = 'http://localhost';

type Method = 'GET' | 'POST' | 'DELETE';
type Route = Partial<Record<Method, APIRoute>>;

/** One browser: it keeps its cookies and always calls from the same address. */
export function browser(db: TestDb, headers: Record<string, string> = { 'cf-connecting-ip': '203.0.113.7' }) {
  Object.assign(env, { DB: asD1(db), BETTER_AUTH_SECRET: 'a'.repeat(64), PUBLIC_SITE_URL: SITE, RESEND_API_KEY: 're_test' });
  const cookies = new Map<string, string>();

  /** Calls one of the files in src/pages/api the way the browser would. */
  async function call(route: Route, method: Method, path: string, body?: object): Promise<Response> {
    const request = new Request(SITE + path, {
      method,
      headers: {
        ...headers,
        origin: SITE,
        'content-type': 'application/json',
        cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; '),
      },
      body: body && JSON.stringify(body),
    });
    const res = await route[method]!({ request, url: new URL(request.url) } as APIContext);
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(';');
      const at = pair.indexOf('=');
      const [name, value] = [pair.slice(0, at), pair.slice(at + 1)];
      if (value) cookies.set(name, value);
      else cookies.delete(name);
    }
    return res;
  }

  const send = (method: Method, path: string, body?: object) => call(auth, method, `/api/auth${path}`, body);

  return {
    call,
    post: (path: string, body: object = {}) => send('POST', path, body),
    get: (path: string) => send('GET', path),
    signUp: (email: string, password: string) => send('POST', '/sign-up/email', { email, password, name: 'Ada' }),
    signIn: (email: string, password: string) => send('POST', '/sign-in/email', { email, password }),
    /** Who the server thinks this is. */
    whoami: async () => ((await (await send('GET', '/get-session')).json()) as { user: { email: string } } | null)?.user.email ?? null,
  };
}
