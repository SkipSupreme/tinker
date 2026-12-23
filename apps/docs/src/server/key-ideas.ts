import { and, eq, lte } from 'drizzle-orm';
import type { DB } from './db';
import { keyIdea } from './schema';

/** One sentence, and a thoughtful one can be long. The box on the page stops here too. */
export const KEY_IDEA_MAX_LEN = 500;

export interface KeyIdea {
  /** Empty if they took it back. The row stays, so that an older one can't come back in its place. */
  text: string;
  updatedAt: Date;
}

/**
 * Saves the one thing somebody wants to remember from a module, and returns the one
 * the account has afterwards. That is the newest, in whatever order they arrive: a
 * phone that was offline can send one that is older than the one from the laptop.
 */
export async function saveKeyIdea(db: DB, userId: string, moduleSlug: string, text: string, writtenAt: Date, now: Date = new Date()): Promise<KeyIdea> {
  // A clock can be ahead, and then no later one would ever win.
  const at = new Date(Math.min(writtenAt.getTime(), now.getTime()));
  await db
    .insert(keyIdea)
    .values({ userId, moduleSlug, text, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({
      target: [keyIdea.userId, keyIdea.moduleSlug],
      set: { text, updatedAt: at },
      setWhere: lte(keyIdea.updatedAt, at),
    });
  return (await getKeyIdea(db, userId, moduleSlug)) ?? { text, updatedAt: at };
}

export async function getKeyIdea(db: DB, userId: string, moduleSlug: string): Promise<KeyIdea | null> {
  const row = await db
    .select({ text: keyIdea.text, updatedAt: keyIdea.updatedAt })
    .from(keyIdea)
    .where(and(eq(keyIdea.userId, userId), eq(keyIdea.moduleSlug, moduleSlug)))
    .get();
  return row ?? null;
}
