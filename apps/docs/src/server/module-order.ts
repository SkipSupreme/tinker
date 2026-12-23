/** Each module's place in the course (m1 is 1), read once per worker. */
import { getCollection } from 'astro:content';

let cached: Map<string, number> | null = null;
let cachedPromise: Promise<Map<string, number>> | null = null;

export async function loadModuleOrder(): Promise<Map<string, number>> {
  if (cached) return cached;
  if (cachedPromise) return cachedPromise;
  cachedPromise = (async () => {
    const entries = await getCollection('modules');
    cached = new Map(entries.map((e) => [e.id, e.data.order]));
    return cached;
  })();
  return cachedPromise;
}
