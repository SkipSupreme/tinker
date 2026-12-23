import { and, eq, isNotNull } from 'drizzle-orm';
import type { DB } from './db';
import { lessonView } from './schema';

/** When each lesson was finished, for the ones that are. */
export async function getCompletedLessonDates(db: DB, userId: string): Promise<Map<string, Date>> {
  const rows = await db
    .select({ slug: lessonView.lessonSlug, at: lessonView.completedAt })
    .from(lessonView)
    .where(and(eq(lessonView.userId, userId), isNotNull(lessonView.completedAt)));
  return new Map(rows.map((r) => [r.slug, r.at!]));
}

/** The day the last of these was finished. Null while any of them is not. */
export function finishedOn(lessons: readonly { slug: string }[], completed: ReadonlyMap<string, Date>): Date | null {
  const dates = lessons.flatMap((l) => completed.get(l.slug) ?? []);
  if (dates.length === 0 || dates.length < lessons.length) return null;
  return new Date(Math.max(...dates.map(Number)));
}
