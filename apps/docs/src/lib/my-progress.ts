/** A learner's progress, whether it lives in their account or in this browser. */
import { isAuthed } from './auth-state';
import { readLocalLessons } from './local-progress';
import { syncToAccount } from './sync';

export interface LessonProgress {
  finished: boolean;
  /** ms since 1970. */
  lastSeen: number;
}
export type Progress = ReadonlyMap<string, LessonProgress>;

function here(): Map<string, LessonProgress> {
  return new Map(readLocalLessons().map((l) => [l.lesson_slug, { finished: l.completed_at !== null, lastSeen: Date.parse(l.last_seen_at) }]));
}

/**
 * Calls `show` right away with what this browser knows, and again once the
 * account has answered, so nobody waits on the network to see their place.
 */
export async function showProgress(show: (progress: Progress) => void): Promise<void> {
  const known = here();
  show(known);
  if (!(await isAuthed())) return;
  await syncToAccount();
  try {
    const res = await fetch('/api/me/state?course=ml-math', { credentials: 'same-origin' });
    if (!res.ok) return;
    const body = (await res.json()) as { progress?: Record<string, { completedAt: string | null; lastSeenAt: string }> };
    for (const [slug, row] of Object.entries(body.progress ?? {})) {
      const local = known.get(slug);
      known.set(slug, { finished: row.completedAt !== null || !!local?.finished, lastSeen: Math.max(Date.parse(row.lastSeenAt), local?.lastSeen ?? 0) });
    }
    show(known);
  } catch {
    /* offline: what this browser knows is still true */
  }
}

/** What to open next: the newest unfinished lesson, or else the one after the newest finished. */
export function nextLesson(courseOrder: readonly string[], progress: Progress): string | null {
  const seen = courseOrder.filter((slug) => progress.has(slug));
  if (seen.length === 0) return null;
  const newest = (slugs: string[]) => slugs.reduce<string | null>((a, b) => (a && progress.get(a)!.lastSeen >= progress.get(b)!.lastSeen ? a : b), null);
  const open = newest(seen.filter((slug) => !progress.get(slug)!.finished));
  if (open) return open;
  const last = courseOrder.indexOf(newest(seen)!);
  const todo = (slug: string) => !progress.get(slug)?.finished;
  return courseOrder.slice(last + 1).find(todo) ?? courseOrder.find(todo) ?? null;
}
