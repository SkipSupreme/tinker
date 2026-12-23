/**
 * Sent with every response. src/middleware.ts adds them to pages the Worker
 * renders, and scripts/finish-build.mjs writes them to the `_headers` file for
 * everything Cloudflare serves straight from the build.
 */

/** Everything comes from this site, apart from Cloudflare's own visit counter. */
const CSP = {
  'default-src': "'self'",
  'base-uri': "'self'",
  'form-action': "'self'",
  'frame-ancestors': "'none'",
  'object-src': "'none'",
  'img-src': "'self' data:",
  // KaTeX's smallest fonts are inlined into the CSS.
  'font-src': "'self' data:",
  // Astro starts its islands with inline scripts, and code samples carry their colors inline.
  'style-src': "'self' 'unsafe-inline'",
  // The wasm part is for the lesson that runs Python. It doesn't allow eval.
  'script-src': "'self' 'unsafe-inline' 'wasm-unsafe-eval' https://static.cloudflareinsights.com",
  'connect-src': "'self' https://cloudflareinsights.com",
  'manifest-src': "'self'",
};

export const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': Object.entries(CSP).map((rule) => rule.join(' ')).join('; '),
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': ['camera', 'microphone', 'geolocation', 'payment', 'usb', 'magnetometer', 'accelerometer', 'gyroscope'].map((x) => `${x}=()`).join(', '),
};
