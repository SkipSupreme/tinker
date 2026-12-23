// From the model's 65 scores to one character.
import { M18_CONFIG } from './engine/config';

export interface Knobs {
  temperature: number;
  /** Only the K likeliest characters may be picked. 65 keeps them all. */
  topK: number;
  /** Only as many characters as it takes to hold this much of the probability. 1 keeps them all. */
  topP: number;
}

export interface Ranked {
  /** Character ids, likeliest first. */
  ids: number[];
  /** Their probabilities in the same order, after the temperature. */
  p: number[];
  /** How many of them may be picked. */
  kept: number;
  /** What the kept ones add up to. */
  mass: number;
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Temperature first, then top-k, then top-p on what top-k left. */
export function rank(scores: ArrayLike<number>, { temperature, topK, topP }: Knobs): Ranked {
  const all = Array.from(scores);
  const top = Math.max(...all);
  // The top one is 1 at any temperature. Zero would make it 0 divided by 0.
  const weights = all.map((s) => (s === top ? 1 : Math.exp((s - top) / temperature)));
  const total = sum(weights);
  const ids = all.map((_, id) => id).sort((a, b) => weights[b] - weights[a] || a - b);
  const p = ids.map((id) => weights[id] / total);

  const inK = Math.min(topK, ids.length);
  // The last few can be so unlikely that the sum gets to 1 without them.
  const enough = topP >= 1 ? Infinity : topP * sum(p.slice(0, inK)) - 1e-9;
  let kept = 0;
  let mass = 0;
  do mass += p[kept++]; while (kept < inK && mass < enough);
  return { ids, p, kept, mass };
}

/** Where in the ranking a throw of the dice lands. `dice` is from 0 up to 1. */
export function pick({ p, kept, mass }: Ranked, dice: number): number {
  let left = dice * mass;
  for (let i = 0; i < kept; i++) if ((left -= p[i]) < 0) return i;
  return kept - 1;
}

/** Scores for the character that comes after `ids`. */
export type Next = (ids: number[]) => Promise<Float32Array>;

export interface Letter {
  id: number;
  scores: Float32Array;
}

/** The id of a line break. */
const NEW_LINE = 0;

/**
 * Writes one character at a time, so whoever is reading can stop at any point.
 * The model can only follow on from something, so without a prompt it gets a
 * line break.
 */
export async function* write(next: Next, prompt: number[], length: number, knobs: Knobs, dice: () => number): AsyncGenerator<Letter> {
  const ids = prompt.length > 0 ? prompt.slice(-M18_CONFIG.contextLen) : [NEW_LINE];
  for (let n = 0; n < length; n++) {
    const scores = await next(ids);
    const ranked = rank(scores, knobs);
    const id = ranked.ids[pick(ranked, dice())];
    ids.push(id);
    // It can't look back any further, and the credits never stop.
    if (ids.length > M18_CONFIG.contextLen) ids.shift();
    yield { id, scores };
  }
}
