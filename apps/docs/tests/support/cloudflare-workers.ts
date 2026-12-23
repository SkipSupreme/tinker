/** Stands in for Cloudflare's own module. A test puts in what the Worker would have. */
export const env: Record<string, unknown> = {};
export const waitUntil = (promise: Promise<unknown>): void => void promise.catch(() => {});
