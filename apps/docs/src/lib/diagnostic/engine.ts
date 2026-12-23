/**
 * Finds where a learner should start, with a binary search over the seven levels
 * in items.ts.
 *
 * Knowing a level counts as knowing the ones below it, and missing one counts
 * against the ones above, so everybody is asked about three levels. When it
 * is not sure, it starts them lower: skimming something you know costs a few
 * minutes, and starting too high costs the course.
 *
 * Nothing here is random. To vary the questions, pass createSession a shuffled list.
 */
import { ITEMS, LEVELS, CLEARED_ALL, type DiagnosticItem, type Level } from './items';

const ALL_LEVELS = Object.keys(LEVELS).map(Number) as Level[];
const TOP = Math.max(...ALL_LEVELS);
const START_LEVEL: Level = 4;

export interface DiagnosticSession {
  /** Highest level they know. 0 when we have not found one. */
  lo: number;
  /** Lowest level they missed. One past the top when we have not found one. */
  hi: number;
  /** The level being asked about. */
  target: Level;
  answered: { itemId: string; level: Level; correct: boolean }[];
  pool: DiagnosticItem[];
  done: boolean;
}

export function createSession(items: DiagnosticItem[] = ITEMS): DiagnosticSession {
  return { lo: 0, hi: TOP + 1, target: START_LEVEL, answered: [], pool: items, done: false };
}

/** The next question, or null when there is nothing left to ask. */
export function nextItem(s: DiagnosticSession): DiagnosticItem | null {
  if (s.done) return null;
  const left = s.pool.filter((it) => it.level === s.target && !s.answered.some((a) => a.itemId === it.id));
  // One right and one wrong so far. A hard question tells knowing from guessing.
  const tied = s.answered.filter((a) => a.level === s.target).length >= 2;
  const order = tied ? ['hard', 'core', 'easy'] : ['core', 'easy', 'hard'];
  return left.sort((a, b) => order.indexOf(a.difficulty) - order.indexOf(b.difficulty))[0] ?? null;
}

/** Two right is a yes and two wrong is a no. One of each needs a third question. */
function verdict(answers: { correct: boolean }[]): 'knows' | 'missed' | 'unsure' {
  const right = answers.filter((a) => a.correct).length;
  if (right >= 2) return 'knows';
  return answers.length - right >= 2 ? 'missed' : 'unsure';
}

export function recordAnswer(s: DiagnosticSession, item: DiagnosticItem, correct: boolean): DiagnosticSession {
  if (s.done) return s;
  const answered = [...s.answered, { itemId: item.id, level: item.level, correct }];
  const next = { ...s, answered };
  const found = verdict(answered.filter((a) => a.level === item.level));
  if (found === 'unsure') return { ...next, done: nextItem(next) === null };
  if (found === 'knows') next.lo = item.level;
  else next.hi = item.level;
  next.target = Math.floor((next.lo + next.hi) / 2) as Level;
  next.done = next.hi - next.lo <= 1;
  return next;
}

export type StrandStatus = 'passed' | 'start' | 'ahead';

export interface PlacementResult {
  entryModule: string;
  /** The level they start at, or `cleared` when they know all of them. */
  entryLevel: Level | 'cleared';
  itemsAnswered: number;
  strands: { level: Level; strand: string; status: StrandStatus }[];
  frontier: { lo: number; hi: number };
}

export function result({ lo, hi, answered }: DiagnosticSession): PlacementResult {
  const cleared = lo >= TOP;
  const start = (lo + 1) as Level;
  return {
    entryModule: cleared ? CLEARED_ALL : LEVELS[start].entryModule,
    entryLevel: cleared ? 'cleared' : start,
    itemsAnswered: answered.length,
    strands: ALL_LEVELS.map((level) => ({
      level,
      strand: LEVELS[level].strand,
      status: level <= lo ? 'passed' : level === start ? 'start' : 'ahead',
    })),
    frontier: { lo, hi },
  };
}
