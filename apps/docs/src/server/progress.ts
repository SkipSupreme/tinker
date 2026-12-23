import { eq, sql } from 'drizzle-orm';
import type { LessonRecord } from '../lib/lesson-record';
import type { DB } from './db';
import type { LessonPlace } from './lesson-slugs';
import { lessonView } from './schema';

export interface LessonProgress extends LessonPlace {
  lessonSlug: string;
  record: LessonRecord;
}

// D1 allows 100 bound values in a statement, and each row uses 10.
// https://developers.cloudflare.com/d1/platform/limits/
const ROWS_PER_STATEMENT = 10;

/**
 * Adds what a browser knows about some lessons to what the account knows. It is
 * mergeLessons from lib/lesson-record.ts in SQL, so that two devices can do it at
 * the same moment. Doing it twice changes nothing.
 */
export async function mergeProgress(db: DB, userId: string, lessons: readonly LessonProgress[], now: Date = new Date()): Promise<void> {
  /** A clock can be ahead, and nobody has finished anything tomorrow. */
  const past = (ms: number) => Math.min(ms, now.getTime());
  const rows = lessons.map(({ record: r, ...place }) => ({
    userId,
    ...place,
    firstSeenAt: new Date(past(r.firstSeen)),
    lastSeenAt: new Date(past(r.lastSeen)),
    completedAt: r.finished === null ? null : new Date(past(r.finished)),
    restarts: r.restarts,
    steps: r.steps,
  }));
  const was = lessonView;
  for (let i = 0; i < rows.length; i += ROWS_PER_STATEMENT) {
    await db
      .insert(lessonView)
      .values(rows.slice(i, i + ROWS_PER_STATEMENT))
      .onConflictDoUpdate({
        target: [lessonView.userId, lessonView.lessonSlug],
        set: {
          // Rows from before December 2026 can have a blank course.
          courseSlug: sql`excluded.course_slug`,
          moduleSlug: sql`excluded.module_slug`,
          firstSeenAt: sql`min(${was.firstSeenAt}, excluded.first_seen_at)`,
          lastSeenAt: sql`max(${was.lastSeenAt}, excluded.last_seen_at)`,
          completedAt: sql`min(coalesce(${was.completedAt}, excluded.completed_at), coalesce(excluded.completed_at, ${was.completedAt}))`,
          restarts: sql`max(${was.restarts}, excluded.restarts)`,
          steps: sql`case
            when excluded.restarts > ${was.restarts} then excluded.steps
            when excluded.restarts < ${was.restarts} then ${was.steps}
            else (select json_group_array(value) from (select value from json_each(${was.steps}) union select value from json_each(excluded.steps)))
          end`,
        },
      });
  }
}

/** Everything the account knows, by lesson. */
export async function getProgress(db: DB, userId: string): Promise<Record<string, LessonRecord>> {
  const rows = await db.select().from(lessonView).where(eq(lessonView.userId, userId));
  return Object.fromEntries(
    rows.map((r) => [
      r.lessonSlug,
      {
        firstSeen: r.firstSeenAt.getTime(),
        lastSeen: r.lastSeenAt.getTime(),
        finished: r.completedAt?.getTime() ?? null,
        restarts: r.restarts,
        steps: r.steps,
      },
    ]),
  );
}
