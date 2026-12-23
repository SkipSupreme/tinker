import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1';
import * as schema from './schema';

export type DB = DrizzleD1Database<typeof schema>;

export function getDb(binding: D1Database): DB {
  if (!binding) {
    throw new Error('D1 binding missing: check wrangler.jsonc');
  }
  return drizzle(binding, { schema });
}

/** The driver wraps what the database said in an error of its own. This is the one underneath. */
function underneath(e: unknown): unknown {
  let at = e;
  while (at instanceof Error && at.message.startsWith('Failed query') && at.cause) at = at.cause;
  return at;
}

/** Something with the same key was there already. */
export const isDuplicate = (e: unknown): boolean => String(underneath(e)).includes('UNIQUE constraint failed');

/**
 * What went wrong, for the log. The driver's own message has the query and every
 * value in it, and those can be somebody's notes or password.
 */
export function reason(e: unknown): string {
  const said = String(underneath(e));
  return said.includes('Failed query') ? 'A query failed' : said;
}
