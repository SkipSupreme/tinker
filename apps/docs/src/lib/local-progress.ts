/**
 * Lesson progress kept in this browser. It is the only record a learner without
 * an account has, and it moves into the account when they make one.
 */
import { lessonCompletedKey, lessonUnlockedKey, LS_KEY } from './storage-keys';

/** The shape /api/progress/merge accepts. */
export interface LocalLesson {
  lesson_slug: string;
  first_seen_at: string;
  last_seen_at: string;
  view_count: number;
  completed_at: string | null;
}

// Safari's private mode and blocked site data throw on access. Progress then
// lasts for the page view, and the lesson still works.
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* nothing to do: see read() */
  }
}

const isDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

export function readLocalLessons(): LocalLesson[] {
  let rows: unknown;
  try {
    rows = JSON.parse(read(LS_KEY.progress) ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row): LocalLesson[] => {
    const r = row as Partial<LocalLesson> | null;
    if (!r || typeof r.lesson_slug !== 'string' || !isDate(r.last_seen_at)) return [];
    // Until December 2026, finishing a lesson set only its own flag and never
    // reached this list, so signing up lost it.
    const finished = isDate(r.completed_at) ? r.completed_at : isLessonFinished(r.lesson_slug) ? r.last_seen_at : null;
    return [{
      lesson_slug: r.lesson_slug,
      first_seen_at: isDate(r.first_seen_at) ? r.first_seen_at : r.last_seen_at,
      last_seen_at: r.last_seen_at,
      view_count: r.view_count ?? 1,
      completed_at: finished,
    }];
  });
}

function update(slug: string, change: (row: LocalLesson) => LocalLesson): void {
  const now = new Date().toISOString();
  const rows = readLocalLessons();
  const row = rows.find((r) => r.lesson_slug === slug) ?? { lesson_slug: slug, first_seen_at: now, last_seen_at: now, view_count: 0, completed_at: null };
  write(LS_KEY.progress, JSON.stringify([...rows.filter((r) => r.lesson_slug !== slug), change({ ...row, last_seen_at: now })]));
}

export const recordLocalView = (slug: string) => update(slug, (r) => ({ ...r, view_count: r.view_count + 1 }));
export const recordLocalFinish = (slug: string) => update(slug, (r) => ({ ...r, completed_at: r.completed_at ?? r.last_seen_at }));
export const clearLocalLessons = () => write(LS_KEY.progress, null);

export const isLessonFinished = (slug: string) => read(lessonCompletedKey(slug)) === '1';
export const setLessonFinished = (slug: string, done: boolean) => write(lessonCompletedKey(slug), done ? '1' : null);

/** How many steps of a lesson are done. */
export function readStep(slug: string): number {
  const n = Number(read(lessonUnlockedKey(slug)) ?? 0);
  return Number.isInteger(n) && n > 0 ? n : 0;
}
/** Whether this browser has opened the lesson, even if it was then started over. */
export const hasStep = (slug: string) => read(lessonUnlockedKey(slug)) !== null;
export const writeStep = (slug: string, step: number) => write(lessonUnlockedKey(slug), String(step));
