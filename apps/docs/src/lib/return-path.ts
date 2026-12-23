/**
 * Where to send someone after they sign in. The value comes from the address
 * bar, so anyone can put anything in it. The URL parser decides whether it
 * stays on this site, because browsers read things like `//evil.com` and
 * `/\\evil.com` as other sites.
 */
export function returnPath(raw: string | null, site: URL | string, fallback: string): string {
  if (!raw) return fallback;
  const here = new URL(site);
  try {
    const url = new URL(raw, here);
    // Going back to the sign-in page would be a loop.
    if (url.origin !== here.origin || url.pathname.startsWith('/auth')) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
