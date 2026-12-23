import { defineMiddleware } from 'astro:middleware';
import { SECURITY_HEADERS } from './security-headers';

/** Pages for working on Tinker. scripts/finish-build.mjs also leaves them out of the build. */
const isInternal = (path: string) => /^\/(dev|examples)(\/|$)/.test(path);

export const onRequest = defineMiddleware(async ({ url }, next) => {
  if (import.meta.env.PROD && isInternal(url.pathname)) return new Response('Not found', { status: 404 });
  const response = await next();
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!response.headers.has(name)) response.headers.set(name, value);
  }
  return response;
});
