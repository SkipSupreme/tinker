/** Small things the module 14 widgets share. */
import { COUNTS, TIMES } from './letter-pairs';

/** What to call the characters that would get lost in a sentence. */
export const NAMES: Readonly<Record<string, string>> = {
  ' ': 'a space',
  '\n': 'a line break',
  '·': 'the end',
  ',': 'a comma',
  '.': 'a period',
  ':': 'a colon',
  ';': 'a semicolon',
  '!': 'an exclamation mark',
  '?': 'a question mark',
  '-': 'a hyphen',
  "'": 'an apostrophe',
};

export const percent = (p: number): string =>
  p === 0 ? '0%' : p >= 0.995 ? '100%' : p >= 0.095 ? `${Math.round(100 * p)}%` : `${(100 * p).toFixed(p < 0.0095 ? 2 : 1).replace(/\.?0+$/, '') || '0'}%`;

/** The chances of what comes after character `id`, as counted in the plays. */
export const after = (id: number): number[] => COUNTS[id].map((n) => n / TIMES[id]);

/** The likeliest first. Two that are tied stay in the order they had. */
export const ranked = (chances: readonly number[]): number[] => chances.map((_, id) => id).sort((a, b) => chances[b] - chances[a]);

/**
 * Raises every chance to the power 1/temperature and shares them out again, which comes to
 * the same thing as dividing the scores by the temperature. Only the `keep` likeliest stay in.
 */
export function temper(chances: readonly number[], temperature: number, keep = Infinity): number[] {
  const order = ranked(chances);
  const top = chances[order[0]];
  const kept = chances.map(() => 0);
  for (const id of order.slice(0, keep)) kept[id] = (chances[id] / top) ** (1 / temperature);
  const total = kept.reduce((a, b) => a + b, 0);
  return kept.map((share) => share / total);
}
