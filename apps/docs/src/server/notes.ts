import { and, eq, sql } from 'drizzle-orm';
import type { DB } from './db';
import { note } from './schema';

/** In UTF-16 units, like `maxlength` on the page. The box stops at 20,000, and two versions put together can be longer. */
export const NOTE_MAX_LENGTH = 100_000;

export interface Note {
  body: string;
  /** Changes with every save, so it also says which version this is. */
  updatedAt: Date;
}

const theNote = (userId: string, lessonSlug: string) => and(eq(note.userId, userId), eq(note.lessonSlug, lessonSlug));

/**
 * Saves a note, unless somebody has changed it since the version it was based on.
 * Then nothing is written, and the answer has what is there now.
 */
export async function saveNote(
  db: DB,
  userId: string,
  lessonSlug: string,
  body: string,
  basedOn: Date | null,
  now: Date = new Date(),
): Promise<{ saved: true; updatedAt: Date } | { saved: false; current: Note }> {
  for (;;) {
    const [written] = await db
      .insert(note)
      .values({ userId, lessonSlug, body, updatedAt: now })
      .onConflictDoUpdate({
        target: [note.userId, note.lessonSlug],
        // Two saves in one millisecond are still two versions.
        set: { body, updatedAt: sql`max(excluded.updated_at, ${note.updatedAt} + 1)` },
        setWhere: basedOn ? eq(note.updatedAt, basedOn) : sql`false`,
      })
      .returning({ updatedAt: note.updatedAt });
    if (written) return { saved: true, updatedAt: written.updatedAt };
    const current = await getNote(db, userId, lessonSlug);
    // The same words are there already: this save came twice.
    if (current?.body === body) return { saved: true, updatedAt: current.updatedAt };
    if (current) return { saved: false, current };
    // Deleted between the two statements, so there is nothing in the way now.
  }
}

export async function getNote(db: DB, userId: string, lessonSlug: string): Promise<Note | null> {
  const row = await db.select({ body: note.body, updatedAt: note.updatedAt }).from(note).where(theNote(userId, lessonSlug)).get();
  return row ?? null;
}
