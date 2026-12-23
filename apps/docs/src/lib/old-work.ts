/**
 * What the site kept in people's browsers until December 2026, and the only place
 * that still knows. lib/work.ts takes it over the first time a page opens. Once
 * nobody has any of it left, this file can go.
 */
import { newRecord, type LessonRecord } from './lesson-record';
import { parseStored, readStored, store, storedKeys } from './storage';
import type { Answer, Placement } from './work';

const LESSONS = 'tinker:progress:v1';
const ANSWERS = 'tinker:fsrs-seed-retry:v1';
const PLACEMENT = 'tinker:placement';
const FINISHED = /^tinker:lesson:(.+):completed$/;
/** How far someone was in the lessons as they were then, and things nobody reads any more. */
const GONE = /^tinker:(lesson:.+:unlocked|xp|stuck-last-shown)$/;

const RATINGS: readonly unknown[] = ['again', 'hard', 'good', 'easy'];
const list = (key: string): Record<string, unknown>[] => {
  const rows = parseStored(readStored(key));
  return Array.isArray(rows) ? rows.filter((r) => typeof r === 'object' && r !== null) : [];
};
const time = (date: unknown): number => (typeof date === 'string' ? Date.parse(date) : NaN);

export interface OldWork {
  lessons: [slug: string, LessonRecord][];
  answers: { user: string; id: string; answer: Answer }[];
  placement: { course: string; data: Placement } | null;
}

export function readOldWork(): OldWork {
  const lessons = list(LESSONS).flatMap((row): OldWork['lessons'] => {
    const { lesson_slug: slug, first_seen_at: first, last_seen_at: last } = row;
    const [firstSeen, lastSeen] = [time(first), time(last)];
    if (typeof slug !== 'string' || slug === '' || Number.isNaN(lastSeen)) return [];
    // Finishing a lesson set a flag of its own and left this list alone, so there is no date.
    const finished = readStored(`tinker:lesson:${slug}:completed`) === '1' ? lastSeen : null;
    return [[slug, { ...newRecord(lastSeen), firstSeen: Number.isNaN(firstSeen) ? lastSeen : firstSeen, finished }]];
  });
  const answers = list(ANSWERS).flatMap((row): OldWork['answers'] => {
    const { step_id, answer, rating, user_id: user, queued_at: at } = row;
    if (typeof step_id !== 'string' || typeof user !== 'string' || typeof at !== 'number' || !RATINGS.includes(rating)) return [];
    // The same id every time, so that nothing counts twice if this runs twice.
    return [{ user, id: `old-${at}-${step_id}`, answer: { step_id, answer: String(answer ?? ''), rating: rating as Answer['rating'], answered_at: at, review: false } }];
  });
  const data = parseStored(readStored(PLACEMENT)) as Placement | null;
  const course = data?.course_slug;
  const known = typeof course === 'string' && typeof data?.entry_module === 'string' && !Number.isNaN(time(data.taken_at));
  return { lessons, answers, placement: known ? { course, data: data! } : null };
}

export function forgetOldWork(): void {
  for (const key of storedKeys()) if ([LESSONS, ANSWERS, PLACEMENT].includes(key) || FINISHED.test(key) || GONE.test(key)) store(key, null);
}
