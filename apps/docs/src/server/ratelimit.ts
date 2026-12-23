import { sql } from 'drizzle-orm';
import type { DB } from './db';
import { rateLimit } from './schema';

/**
 * A minute for everything. Better Auth keeps its own counts in the same table
 * and clears out rows that are older than its window, which is a minute too.
 */
const WINDOW_MS = 60_000;

/**
 * Allows `limit` calls per key in each minute. A minute starts with the first
 * call and ends 60 seconds later, however many calls there were in it. Counting
 * is one statement, so calls at the same moment all count.
 */
export async function checkRateLimit(db: DB, key: string, limit: number): Promise<{ allowed: boolean }> {
  const now = Date.now();
  const over = sql`${rateLimit.lastRequest} <= ${now - WINDOW_MS}`;
  const [row] = await db
    .insert(rateLimit)
    .values({ id: crypto.randomUUID(), key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${over} then 1 else ${rateLimit.count} + 1 end`,
        lastRequest: sql`case when ${over} then ${now} else ${rateLimit.lastRequest} end`,
      },
    })
    .returning({ count: rateLimit.count });
  return { allowed: row.count <= limit };
}
