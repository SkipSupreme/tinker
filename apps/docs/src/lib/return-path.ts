/**
 * Where to send someone after they sign in. The value comes from the address
 * bar, so anyone can put anything in it. The URL parser decides whether it
 * stays on this site, because browsers read things like `//evil.com` and
 * `/\\evil.com` as other sites. It has to decide about the answer as well:
 * `/.//evil.com` is a path of ours that comes out as `//evil.com`.
 */
export function returnPath(raw: string | null, site: URL | string, fallback: string): string {
  if (!raw) return fallback;
  const here = new URL(site);
  try {
    const url = new URL(raw, here);
    const path = url.pathname + url.search + url.hash;
    if (url.origin !== here.origin || new URL(path, here).origin !== here.origin) return fallback;
    // Going back to the sign-in page would be a loop.
    return url.pathname === '/auth' || url.pathname.startsWith('/auth/') ? fallback : path;
  } catch {
    return fallback;
  }
}

/** A link to the sign-in page, which goes on to `next` afterwards if there is one. */
export const authLink = (mode: 'signin' | 'signup' | 'forgot' | 'reset', next?: string | null) =>
  `/auth?mode=${mode}${next ? `&callbackURL=${encodeURIComponent(next)}` : ''}`;
