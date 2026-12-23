import type { MiddlewareHandler } from 'astro';
import { SECURITY_HEADERS } from './security-headers';

/** Pages for working on Tinker. They get built, but scripts/finish-build.mjs keeps them out of what is deployed. */
const isInternal = (path: string) => /^\/(dev|examples)(\/|$)/.test(path);

const answer: MiddlewareHandler = ({ url, isPrerendered }, next) => {
  // Nobody can sign in on www, because the cookies belong to the plain address.
  // Built pages never get here, so Base.astro does the same in the browser.
  if (url.hostname.startsWith('www.')) return new Response(null, { status: 301, headers: { location: url.href.replace('//www.', '//') } });
  if (import.meta.env.PROD && !isPrerendered && isInternal(url.pathname)) return new Response('Not found', { status: 404 });
  return next();
};

export const onRequest: MiddlewareHandler = async (context, next) => {
  const response = (await answer(context, next)) as Response;
  // What the server makes on the spot is about whoever asked, so nobody else gets a copy.
  if (!context.isPrerendered && !response.headers.has('cache-control')) response.headers.set('cache-control', 'private, no-store');
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!response.headers.has(name)) response.headers.set(name, value);
  }
  return response;
};
