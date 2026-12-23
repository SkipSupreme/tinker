import { and, desc, eq, isNull } from 'drizzle-orm';
import { bookmark } from './schema';
import type { DB } from './db';

export async function createBookmark(db: DB, userId: string, lessonSlug: string): Promise<{ id: string; created: boolean }> {
  for (;;) {
    const id = crypto.randomUUID();
    const inserted = await db
      .insert(bookmark)
      .values({ id, userId, lessonSlug, createdAt: new Date() })
      .onConflictDoNothing()
      .returning({ id: bookmark.id });
    if (inserted.length > 0) return { id, created: true };
    const existing = await db
      .select({ id: bookmark.id })
      .from(bookmark)
      .where(and(eq(bookmark.userId, userId), eq(bookmark.lessonSlug, lessonSlug), isNull(bookmark.anchor)))
      .get();
    if (existing) return { id: existing.id, created: false };
    // Another tab removed it between the two statements, so there is room for it now.
  }
}

export async function deleteBookmark(
  db: DB,
  userId: string,
  bookmarkId: string,
): Promise<{ deleted: boolean }> {
  // Somebody else's looks the same as one that doesn't exist.
  const gone = await db.delete(bookmark).where(and(eq(bookmark.id, bookmarkId), eq(bookmark.userId, userId))).returning({ id: bookmark.id });
  return { deleted: gone.length > 0 };
}

export async function listBookmarks(db: DB, userId: string) {
  return db
    .select()
    .from(bookmark)
    .where(and(eq(bookmark.userId, userId), isNull(bookmark.anchor)))
    .orderBy(desc(bookmark.createdAt));
}
