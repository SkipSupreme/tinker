import { eq, sql } from 'drizzle-orm';
import { MOST_STEPS, type LessonRecord } from '../lib/lesson-record';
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

/** The site went up in the spring of 2026. */
const OPENED = Date.UTC(2026, 3, 1);

/**
 * Adds what a browser knows about some lessons to what the account knows. It is
 * mergeLessons from lib/lesson-record.ts in SQL, so that two devices can do it at
 * the same moment. Doing it twice changes nothing.
 */
export async function mergeProgress(db: DB, userId: string, lessons: readonly LessonProgress[], now: Date = new Date()): Promise<void> {
  /** A clock can be wrong. Nobody has finished anything tomorrow, or in 1970. */
  const past = (ms: number) => Math.min(Math.max(ms, OPENED), now.getTime());
  // What somebody did before signing in goes on top of what is there, however often that was started over.
  const counts = new Map<string, number>();
  if (lessons.some((l) => l.record.guest)) {
    const there = await db.select({ slug: lessonView.lessonSlug, restarts: lessonView.restarts }).from(lessonView).where(eq(lessonView.userId, userId));
    for (const { slug, restarts } of there) counts.set(slug, restarts);
  }
  const rows = lessons.map(({ record: r, ...place }) => ({
    userId,
    ...place,
    firstSeenAt: new Date(past(r.firstSeen)),
    lastSeenAt: new Date(past(r.lastSeen)),
    completedAt: r.finished === null ? null : new Date(past(r.finished)),
    restarts: r.guest ? (counts.get(place.lessonSlug) ?? r.restarts) : r.restarts,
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
            else (select json_group_array(value) from (select value from json_each(${was.steps}) union select value from json_each(excluded.steps) order by value limit ${sql.raw(String(MOST_STEPS))}))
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
