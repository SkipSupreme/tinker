/**
 * Lesson progress kept in this browser. It is the only record a learner without
 * an account has, and it moves into the account when they make one.
 */
import { parseStored, readStored, store, storedKeys } from './storage';
import { LESSON_KEYS, lessonCompletedKey, lessonUnlockedKey, LS_KEY } from './storage-keys';

/** The shape /api/progress/merge accepts. */
export interface LocalLesson {
  lesson_slug: string;
  first_seen_at: string;
  last_seen_at: string;
  view_count: number;
  completed_at: string | null;
}

const isDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
/** The longest slug the server takes. */
const MAX_SLUG = 200;

/**
 * Every row the server would take. It refuses a whole batch over one bad row,
 * and that would keep all the other lessons out of the account for good.
 */
export function readLocalLessons(): LocalLesson[] {
  const rows = parseStored(readStored(LS_KEY.progress));
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row): LocalLesson[] => {
    const r = row as Partial<LocalLesson> | null;
    if (!r || typeof r.lesson_slug !== 'string' || r.lesson_slug === '' || r.lesson_slug.length > MAX_SLUG || !isDate(r.last_seen_at)) return [];
    // Until December 2026, finishing a lesson set only its own flag and never
    // reached this list, so signing up lost it.
    const finished = isDate(r.completed_at) ? r.completed_at : isLessonFinished(r.lesson_slug) ? r.last_seen_at : null;
    return [{
      lesson_slug: r.lesson_slug,
      first_seen_at: isDate(r.first_seen_at) ? r.first_seen_at : r.last_seen_at,
      last_seen_at: r.last_seen_at,
      view_count: isCount(r.view_count) ? r.view_count : 1,
      completed_at: finished,
    }];
  });
}

const writeLocalLessons = (rows: LocalLesson[]) => store(LS_KEY.progress, rows.length > 0 ? JSON.stringify(rows) : null);

function update(slug: string, change: (row: LocalLesson) => LocalLesson): void {
  const now = new Date().toISOString();
  const rows = readLocalLessons();
  const row = rows.find((r) => r.lesson_slug === slug) ?? { lesson_slug: slug, first_seen_at: now, last_seen_at: now, view_count: 0, completed_at: null };
  writeLocalLessons([...rows.filter((r) => r.lesson_slug !== slug), change({ ...row, last_seen_at: now })]);
}

export const recordLocalView = (slug: string) => update(slug, (r) => ({ ...r, view_count: r.view_count + 1 }));
export const recordLocalFinish = (slug: string) => update(slug, (r) => ({ ...r, completed_at: r.completed_at ?? r.last_seen_at }));

/** Forgets rows that are in the account now. One that has changed since then stays. */
export function dropLocalLessons(sent: readonly LocalLesson[]): void {
  const gone = new Set(sent.map((r) => JSON.stringify(r)));
  writeLocalLessons(readLocalLessons().filter((r) => !gone.has(JSON.stringify(r))));
}

export const isLessonFinished = (slug: string) => readStored(lessonCompletedKey(slug)) === '1';
export const setLessonFinished = (slug: string, done: boolean) => store(lessonCompletedKey(slug), done ? '1' : null);

/**
 * Which steps of a lesson are done, or null if nobody has got anywhere in this
 * version of it. Once a lesson gains or loses a step, the old answer would point
 * at the wrong ones.
 */
export function readDone(slug: string, version: string): boolean[] | null {
  const [of, steps] = (readStored(lessonUnlockedKey(slug)) ?? '').split(':');
  return of === version && steps ? [...steps].map((c) => c === '1') : null;
}
export const writeDone = (slug: string, version: string, done: readonly boolean[]) =>
  store(lessonUnlockedKey(slug), `${version}:${done.map((d) => (d ? '1' : '0')).join('')}`);

/** Everything someone did here, for when they sign out. It is in their account. */
export function clearProgress(): void {
  for (const key of [LS_KEY.progress, LS_KEY.placement, ...storedKeys().filter((k) => k.startsWith(LESSON_KEYS))]) store(key, null);
}
