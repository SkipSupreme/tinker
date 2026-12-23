/**
 * The module 8 widgets share this. Averages divide by n, for spreads and
 * covariances too, the way LayerNorm and np.var do.
 */
type Numbers = readonly number[];

const add = (xs: Numbers): number => xs.reduce((total, x) => total + x, 0);

/** Chances in whole hundredths that add up to exactly 1, as near to these weights as that allows. */
export function hundredths(weights: Numbers): number[] {
  const total = add(weights);
  const exact = weights.map((w) => (100 * w) / total);
  const whole = exact.map(Math.floor);
  const lost = exact.map((e, i) => e - whole[i]);
  const most = weights.map((_, i) => i).sort((i, j) => lost[j] - lost[i]);
  for (const i of most.slice(0, 100 - add(whole))) whole[i] += 1;
  return whole.map((n) => n / 100);
}

/** 0.1, 0.35, 0.25 becomes 0.1, 0.45, 0.7. Rounded, or the second one would be 0.44999999999999996. */
export function runningTotals(chances: Numbers): number[] {
  let total = 0;
  return chances.map((p) => (total = Math.round((total + p) * 1e9) / 1e9));
}

/** Which one a throw of the dice lands on: the first whose running total is above u. */
export function pick(chances: Numbers, u: number): number {
  const i = runningTotals(chances).findIndex((total) => u < total);
  // Rounding can leave the last total a hair under 1, and u above it.
  return i === -1 ? chances.findLastIndex((p) => p > 0) : i;
}

const even = (xs: Numbers): number[] => xs.map(() => 1 / xs.length);

export const mean = (xs: Numbers, chances: Numbers = even(xs)): number => add(xs.map((x, i) => chances[i] * x));

export function covariance(xs: Numbers, ys: Numbers, chances: Numbers = even(xs)): number {
  const [middleX, middleY] = [mean(xs, chances), mean(ys, chances)];
  return add(xs.map((x, i) => chances[i] * (x - middleX) * (ys[i] - middleY)));
}

/** The standard deviation. */
export const spread = (xs: Numbers, chances: Numbers = even(xs)): number => Math.sqrt(covariance(xs, xs, chances));

/** The height of the Gaussian at x. It's a density, so it can be more than 1. */
export const bell = (x: number, middle = 0, wide = 1): number =>
  Math.exp(-(((x - middle) / wide) ** 2) / 2) / (wide * Math.sqrt(2 * Math.PI));

/** The area under f, by Simpson's rule. */
export function areaUnder(f: (x: number) => number, from: number, to: number): number {
  const STRIPS = 400;
  const step = (to - from) / STRIPS;
  let total = 0;
  for (let i = 0; i <= STRIPS; i++) total += f(from + i * step) * (i === 0 || i === STRIPS ? 1 : i % 2 ? 4 : 2);
  return (total * step) / 3;
}

/** The exact chance of every total that n fair dice can make, from n up to 6n. */
export function diceTotals(n: number): number[] {
  let chances = [1];
  for (let die = 0; die < n; die++) {
    const next = new Array<number>(chances.length + 5).fill(0);
    chances.forEach((p, i) => {
      for (let face = 0; face < 6; face++) next[i + face] += p / 6;
    });
    chances = next;
  }
  return chances;
}

/** Marks where a word starts and where it ends. */
export const EDGE = '·';

export interface Row {
  letters: string[];
  counts: number[];
}

/** For every letter in these words, which letters come next and how often. */
export function countPairs(words: readonly string[]): Map<string, Row> {
  const rows = new Map<string, Row>();
  const pairs = words.flatMap((word) => {
    const letters = [EDGE, ...word, EDGE];
    return letters.slice(1).map((next, i) => [letters[i], next]);
  });
  // The edge comes first in a row and the letters follow in order.
  for (const [first, next] of pairs.sort(([, a], [, b]) => Number(b === EDGE) - Number(a === EDGE) || (a < b ? -1 : Number(a > b)))) {
    const row = rows.get(first) ?? { letters: [], counts: [] };
    rows.set(first, row);
    const at = row.letters.indexOf(next);
    if (at === -1) {
      row.letters.push(next);
      row.counts.push(1);
    } else row.counts[at] += 1;
  }
  return rows;
}

/** Counts divided by their total: the likeliest chances for what was counted. */
export const shares = (counts: Numbers): number[] => counts.map((n) => n / add(counts));

/** One letter after another, each picked from the row of the one before it, until a word ends. */
export function writeWord(rows: Map<string, Row>, dice: () => number): string {
  let word = '';
  let last = EDGE;
  for (;;) {
    const { letters, counts } = rows.get(last)!;
    last = letters[pick(shares(counts), dice())];
    if (last === EDGE) return word;
    word += last;
  }
}
