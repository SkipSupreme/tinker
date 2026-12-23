import { and, desc, eq, sql } from 'drizzle-orm';
import { lessonView } from './schema';
import type { DB } from './db';

export interface ViewInput {
  courseSlug: string;
  moduleSlug: string;
  lessonSlug: string;
}

/** Counts a visit. */
export async function recordView(db: DB, userId: string, { courseSlug, moduleSlug, lessonSlug }: ViewInput): Promise<void> {
  const now = new Date();
  await db
    .insert(lessonView)
    .values({ userId, courseSlug, moduleSlug, lessonSlug, firstSeenAt: now, lastSeenAt: now, viewCount: 1 })
    .onConflictDoUpdate({
      target: [lessonView.userId, lessonView.lessonSlug],
      // Rows written before December 2026 can have a blank course.
      set: { courseSlug, moduleSlug, lastSeenAt: now, viewCount: sql`${lessonView.viewCount} + 1` },
    });
}

/** Marks a lesson finished. Finishing it again keeps the first date. */
export async function recordCompletion(db: DB, userId: string, { courseSlug, moduleSlug, lessonSlug }: ViewInput): Promise<void> {
  const now = new Date();
  await db
    .insert(lessonView)
    .values({ userId, courseSlug, moduleSlug, lessonSlug, firstSeenAt: now, lastSeenAt: now, viewCount: 0, completedAt: now })
    .onConflictDoUpdate({
      target: [lessonView.userId, lessonView.lessonSlug],
      set: { courseSlug, moduleSlug, lastSeenAt: now, completedAt: sql`coalesce(${lessonView.completedAt}, excluded.completed_at)` },
    });
}

export interface AnonProgressEntry extends ViewInput {
  firstSeenAt: Date;
  lastSeenAt: Date;
  viewCount: number;
  completedAt: Date | null;
}

// D1 allows 100 bound values in a statement, and each row uses 8.
const ROWS_PER_STATEMENT = 12;

/**
 * Moves progress made before signing in into the account. Keeps the earliest
 * first visit, the latest visit, and the first finish.
 */
export async function mergeAnonProgress(db: DB, userId: string, entries: AnonProgressEntry[]): Promise<void> {
  for (let i = 0; i < entries.length; i += ROWS_PER_STATEMENT) {
    await db
      .insert(lessonView)
      .values(entries.slice(i, i + ROWS_PER_STATEMENT).map((e) => ({ userId, ...e })))
      .onConflictDoUpdate({
        target: [lessonView.userId, lessonView.lessonSlug],
        set: {
          courseSlug: sql`excluded.course_slug`,
          moduleSlug: sql`excluded.module_slug`,
          firstSeenAt: sql`min(${lessonView.firstSeenAt}, excluded.first_seen_at)`,
          lastSeenAt: sql`max(${lessonView.lastSeenAt}, excluded.last_seen_at)`,
          viewCount: sql`${lessonView.viewCount} + excluded.view_count`,
          completedAt: sql`coalesce(${lessonView.completedAt}, excluded.completed_at)`,
        },
      });
  }
}

export interface ContinueLesson {
  courseSlug: string;
  moduleSlug: string;
  lessonSlug: string;
  lastSeenAt: Date;
}

export async function getMostRecent(
  db: DB,
  userId: string,
  courseSlug: string,
): Promise<ContinueLesson | null> {
  const row = await db
    .select()
    .from(lessonView)
    .where(and(eq(lessonView.userId, userId), eq(lessonView.courseSlug, courseSlug)))
    .orderBy(desc(lessonView.lastSeenAt))
    .limit(1)
    .get();
  if (!row) return null;
  return {
    courseSlug: row.courseSlug,
    moduleSlug: row.moduleSlug,
    lessonSlug: row.lessonSlug,
    lastSeenAt: row.lastSeenAt,
  };
}

export async function getCompletedLessons(db: DB, userId: string): Promise<Set<string>> {
  const rows = await db
    .select({ slug: lessonView.lessonSlug, completedAt: lessonView.completedAt })
    .from(lessonView)
    .where(eq(lessonView.userId, userId));
  return new Set(rows.filter((r) => r.completedAt).map((r) => r.slug));
}
