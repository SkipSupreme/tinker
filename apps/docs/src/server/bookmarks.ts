import { and, desc, eq, isNull } from 'drizzle-orm';
import { bookmark } from './schema';
import type { DB } from './db';

export async function createBookmark(
  db: DB,
  userId: string,
  lessonSlug: string,
  anchor: string | null,
): Promise<{ id: string; created: boolean }> {
  const id = crypto.randomUUID();
  const inserted = await db
    .insert(bookmark)
    .values({ id, userId, lessonSlug, anchor, createdAt: new Date() })
    .onConflictDoNothing()
    .returning({ id: bookmark.id });
  if (inserted.length > 0) return { id, created: true };
  const existing = await db
    .select({ id: bookmark.id })
    .from(bookmark)
    .where(and(eq(bookmark.userId, userId), eq(bookmark.lessonSlug, lessonSlug), anchor === null ? isNull(bookmark.anchor) : eq(bookmark.anchor, anchor)))
    .get();
  // Another tab can delete it between the two statements. Then there is nothing left to point at.
  return { id: existing?.id ?? id, created: false };
}

export async function deleteBookmark(
  db: DB,
  userId: string,
  bookmarkId: string,
): Promise<{ deleted: boolean }> {
  const target = await db
    .select()
    .from(bookmark)
    .where(eq(bookmark.id, bookmarkId))
    .get();
  if (!target) return { deleted: false };
  if (target.userId !== userId) {
    // Foreign ownership: pretend it doesn't exist (don't leak existence).
    return { deleted: false };
  }
  await db.delete(bookmark).where(eq(bookmark.id, bookmarkId));
  return { deleted: true };
}

export async function listBookmarks(db: DB, userId: string) {
  return db
    .select()
    .from(bookmark)
    .where(eq(bookmark.userId, userId))
    .orderBy(desc(bookmark.createdAt));
}
