/** A learner's progress, for the pages that show it. */
import { onSession } from './auth-state';
import { COURSE } from './course-id';
import type { LessonRecord } from './lesson-record';
import { restore } from './sync';
import { items, read, watch, type Placement } from './work';

export interface Progress {
  lessons: ReadonlyMap<string, LessonRecord>;
  placement: Placement | null;
}

/** Calls `show` right away with what this browser knows, and again whenever there is more to know. */
export function showProgress(show: (progress: Progress) => void): void {
  const tell = () => show({ lessons: new Map(items('lesson').map((l) => [l.id, l.data])), placement: read('placement', COURSE)?.data ?? null });
  tell();
  watch('lesson', tell);
  watch('placement', tell);
  onSession(() => void restore());
}

/** A lesson as far as finding the way needs it. */
export interface Stop {
  slug: string;
  module: string;
  /** How many steps it has. */
  steps: number;
}

/** They are in the middle of it, for the first time or once more. */
const isHalfDone = (r: LessonRecord, steps: number) => r.steps.length > 0 && r.steps.length < steps && (r.finished === null || r.restarts > 0);

/**
 * What to open next: the lesson they are in the middle of, or the first one after it
 * that isn't done. Null for somebody new, and when there is nothing left. Doing a step
 * is what moves somebody's place. A look at a lesson only counts when they haven't left
 * another one half done, and it doesn't undo what the quiz said.
 */
export function nextLesson(course: readonly Stop[], { lessons, placement }: Progress): string | null {
  const seen = course.flatMap((stop, at) => {
    const record = lessons.get(stop.slug);
    return record ? [{ at, stop, record, hasBegun: record.steps.length > 0 || record.finished !== null }] : [];
  });
  type Seen = (typeof seen)[number];
  const newest = (some: readonly Seen[]) => some.reduce<Seen | null>((a, b) => (a && a.record.lastSeen >= b.record.lastSeen ? a : b), null);
  const last = newest(seen.filter((s) => s.hasBegun));
  const start = course.findIndex((stop) => stop.module === placement?.entry_module);
  const quizIsNews = placement && start >= 0 && Date.parse(placement.taken_at) > (last?.record.lastSeen ?? -1);
  // Finished before, so looking for what is left would miss it.
  if (last && !quizIsNews && last.record.finished !== null && isHalfDone(last.record, last.stop.steps)) return last.stop.slug;
  const from = quizIsNews ? start : last?.record.finished === null ? last.at : newest(seen)?.at;
  if (from === undefined) return null;
  const todo = (stop: Stop) => !lessons.get(stop.slug)?.finished;
  return (course.slice(from).find(todo) ?? course.find(todo))?.slug ?? null;
}
