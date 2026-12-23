/** What one person has done in one lesson, here or in their account. Times are in ms, like Date.now(). */
export interface LessonRecord {
  firstSeen: number;
  lastSeen: number;
  /** The first time they finished it. */
  finished: number | null;
  /** How often they have started it over. A count, because clocks can be wrong. */
  restarts: number;
  /** The names of the steps they have done since the last time. */
  steps: string[];
  /** Done before anybody signed in. Then `restarts` is a count of its own, and says nothing about the account's. */
  guest?: true;
}

/** Far more than a lesson has, with the names that its steps used to have. The account doesn't keep more. */
export const MOST_STEPS = 100;

export const newRecord = (now: number): LessonRecord => ({ firstSeen: now, lastSeen: now, finished: null, restarts: 0, steps: [] });

/**
 * What two devices know between them. It doesn't matter which comes first, or how
 * often. A step done before the lesson was started over doesn't count any more. What
 * somebody did before signing in always counts, on top of what their account has.
 */
export function mergeLessons(a: LessonRecord, b: LessonRecord): LessonRecord {
  const guest = a.guest && b.guest;
  const counts = [a, b].filter((r) => guest || !r.guest);
  const restarts = Math.max(...counts.map((r) => r.restarts));
  const steps = [a, b].flatMap((r) => (r.restarts === restarts || !counts.includes(r) ? r.steps : []));
  return {
    firstSeen: Math.min(a.firstSeen, b.firstSeen),
    lastSeen: Math.max(a.lastSeen, b.lastSeen),
    finished: a.finished !== null && b.finished !== null ? Math.min(a.finished, b.finished) : (a.finished ?? b.finished),
    restarts,
    steps: [...new Set(steps)].sort().slice(0, MOST_STEPS),
    ...(guest && { guest }),
  };
}

/** Which of a lesson's steps are done. All of them once it's finished, even if it has gained a step since. */
export const stepsDone = (r: LessonRecord | null, names: readonly string[]): boolean[] =>
  names.map((name) => !!r && ((r.finished !== null && r.restarts === 0) || r.steps.includes(name)));

/** After doing a step. The last one finishes the lesson, whichever tab or device the others were done in. */
export function withStep(r: LessonRecord, name: string, names: readonly string[], now: number): LessonRecord {
  const steps = [...new Set([...r.steps, name])].sort();
  const after = { ...r, steps };
  return { ...after, finished: r.finished ?? (stepsDone(after, names).every(Boolean) ? now : null) };
}

export const startedOver = ({ guest: _, ...r }: LessonRecord): LessonRecord => ({ ...r, restarts: r.restarts + 1, steps: [] });
