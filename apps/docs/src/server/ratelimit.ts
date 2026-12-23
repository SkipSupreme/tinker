import { eq } from 'drizzle-orm';
import type { DB } from './db';
import { rateLimit } from './schema';

/**
 * A minute for everything. Better Auth keeps its own counts in the same table
 * and clears out rows that are older than its window, which is a minute too.
 */
const WINDOW_MS = 60_000;

/**
 * Allows `limit` calls per key. The minute starts again with every call that is
 * let through, so someone who keeps going at the limit waits for a quiet minute.
 *
 * Two calls at the same moment can count as one. That is fine for keeping floods
 * out, and no good for anything that has to be exact.
 */
export async function checkRateLimit(db: DB, key: string, limit: number): Promise<{ allowed: boolean }> {
  const now = Date.now();
  const row = await db.select().from(rateLimit).where(eq(rateLimit.key, key)).get();
  const count = row && now - row.lastRequest <= WINDOW_MS ? row.count : 0;
  if (count >= limit) return { allowed: false };
  const set = { count: count + 1, lastRequest: now };
  await db.insert(rateLimit).values({ id: crypto.randomUUID(), key, ...set }).onConflictDoUpdate({ target: rateLimit.key, set });
  return { allowed: true };
}
