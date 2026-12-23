/** The site's own routes, on a test database. */
import type { APIContext, APIRoute } from 'astro';
import * as auth from '../../src/pages/api/auth/[...all]';
import { ACCOUNT_HEADER } from '../../src/lib/course-id';
import { env } from './cloudflare-workers';
import { asD1, type TestDb } from './d1';

export const SITE = 'http://localhost';

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
type Route = Partial<Record<Method, APIRoute>>;
interface Details {
  body?: object;
  /** The account the page says it is about. */
  as?: string;
  /** What Astro takes out of the address, such as `lesson` in notes/[lesson].ts. */
  params?: Record<string, string>;
}

/** One browser: it keeps its cookies until they run out, and always calls from the same address. */
export function browser(db: TestDb, headers: Record<string, string> = { 'cf-connecting-ip': '203.0.113.7' }) {
  Object.assign(env, { DB: asD1(db.sqlite), BETTER_AUTH_SECRET: 'a'.repeat(64), PUBLIC_SITE_URL: SITE, RESEND_API_KEY: 're_test' });
  const jar = new Map<string, { value: string; until: number }>();
  const cookie = () => [...jar].flatMap(([name, { value, until }]) => (until > Date.now() ? [`${name}=${value}`] : [])).join('; ');

  function keep(line: string): void {
    const [pair, ...rules] = line.split(';').map((part) => part.trim());
    const at = pair.indexOf('=');
    const rule = new Map(rules.map((r) => [r.split('=')[0].toLowerCase(), r.split('=')[1] ?? '']));
    const [age, date] = [rule.get('max-age'), rule.get('expires')];
    jar.set(pair.slice(0, at), {
      value: pair.slice(at + 1),
      until: age !== undefined ? Date.now() + Number(age) * 1000 : date !== undefined ? Date.parse(date) : Infinity,
    });
  }

  /** Calls one of the files in src/pages/api the way the browser would. */
  async function call(route: Route, method: Method, path: string, { body, as, params = {} }: Details = {}): Promise<Response> {
    const request = new Request(SITE + path, {
      method,
      headers: { ...headers, origin: SITE, 'content-type': 'application/json', cookie: cookie(), ...(as !== undefined && { [ACCOUNT_HEADER]: as }) },
      body: body && JSON.stringify(body),
    });
    const res = await route[method]!({ request, params, url: new URL(request.url) } as unknown as APIContext);
    res.headers.getSetCookie().forEach(keep);
    return res;
  }

  const send = (method: Method, path: string, body?: object) => call(auth, method, `/api/auth${path}`, { body });
  const session = async () => (await (await send('GET', '/get-session')).json()) as { user: { id: string; email: string } } | null;

  return {
    call,
    cookie,
    post: (path: string, body: object = {}) => send('POST', path, body),
    get: (path: string) => send('GET', path),
    signUp: (email: string, password: string) => send('POST', '/sign-up/email', { email, password, name: 'Ada' }),
    signIn: (email: string, password: string) => send('POST', '/sign-in/email', { email, password }),
    /** Who the server thinks this is. */
    whoami: async () => (await session())?.user.email ?? null,
    id: async () => (await session())!.user.id,
  };
}
