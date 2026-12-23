export type Outcome = 'sent' | 'try-later' | 'give-up';

/** POSTs JSON to our own server and says whether it is worth sending again. */
export async function post(path: string, body: unknown): Promise<Outcome> {
  try {
    const res = await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      // The learner may already be on the way to the next page.
      keepalive: true,
    });
    if (res.ok) return 'sent';
    if ([401, 408, 429].includes(res.status) || res.status >= 500) return 'try-later';
    console.warn(`${path} refused the request`, res.status);
    return 'give-up';
  } catch {
    return 'try-later';
  }
}
