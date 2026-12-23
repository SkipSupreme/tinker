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

/** What to open next: the lesson they were in last, or the one after it. Null for somebody new, and when there is nothing left. */
export function nextLesson(course: readonly { slug: string; module: string }[], { lessons, placement }: Progress): string | null {
  const seen = (slug: string) => lessons.get(slug)?.lastSeen ?? -1;
  const last = course.reduce((a, b, i) => (seen(b.slug) > seen(course[a].slug) ? i : a), 0);
  const start = course.findIndex((l) => l.module === placement?.entry_module);
  // The quiz counts until they have opened a lesson after it.
  const from = placement && start >= 0 && Date.parse(placement.taken_at) > seen(course[last].slug) ? start : seen(course[last].slug) >= 0 ? last : -1;
  if (from < 0) return null;
  const todo = (l: { slug: string }) => !lessons.get(l.slug)?.finished;
  return (course.slice(from).find(todo) ?? course.find(todo))?.slug ?? null;
}
