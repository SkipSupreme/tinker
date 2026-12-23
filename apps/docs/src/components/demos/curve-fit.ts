/**
 * A curve made of powers of x, fitted to ten noisy points. LossCurveDoctor gives
 * it more and more numbers to work with. PriorPenaltyEquivalence leaves it ten
 * and makes big ones expensive.
 */
import type { Vec2 } from 'svelte-mafs';
import { boxMuller, seededRng } from '../../lib/m18/engine/rng';

export const TEN = 10;
/** What the points would show if nothing shook them. */
export const truth = (x: number): number => 1.1 * x * x - 0.5 * x - 0.3;
const NOISE = 0.25;

export interface Points {
  /** The ten the curve is fitted to. */
  seen: Vec2[];
  /** Ten more from the same place, which it never gets to see. */
  fresh: Vec2[];
}

/** Both sets run from left to right without bunching up, one point to each tenth of the way. */
export function tenPoints(seed: string): Points {
  const dice = seededRng(seed);
  const at = (x: number): Vec2 => [x, truth(x) + NOISE * boxMuller(dice)[0]];
  return {
    seen: Array.from({ length: TEN }, (_, k) => at(-0.9 + 0.2 * k + 0.12 * (dice() - 0.5))),
    fresh: Array.from({ length: TEN }, (_, k) => at(-0.95 + 0.19 * (k + dice()))),
  };
}

/** The height at x of a curve with these numbers in it: the first, plus the second times x, plus the third times x squared, and so on. */
export const heightAt = (numbers: readonly number[], x: number): number => numbers.reduceRight((sum, w) => sum * x + w, 0);

/**
 * The numbers that make this as small as it goes:
 *   (average squared miss) + pull / 2 · (sum of the squared numbers)
 * At the lowest point every slope is 0, which is one equation for each number.
 */
export function fitCurve(points: readonly Vec2[], count: number, pull = 0): number[] {
  const powers = points.map(([x]) => Array.from({ length: count }, (_, k) => x ** k));
  const total = (f: (row: number[], point: number) => number) => powers.reduce((sum, row, p) => sum + f(row, p), 0);
  const rows = Array.from({ length: count }, (_, i) => [
    ...Array.from({ length: count }, (_, j) => total((row) => row[i] * row[j]) + (i === j ? (pull * points.length) / 2 : 0)),
    total((row, p) => row[i] * points[p][1]),
  ]);

  // Gaussian elimination, always dividing by the largest number there is.
  for (let c = 0; c < count; c++) {
    const best = rows.reduce((b, row, r) => (r > c && Math.abs(row[c]) > Math.abs(rows[b][c]) ? r : b), c);
    [rows[c], rows[best]] = [rows[best], rows[c]];
    for (let r = c + 1; r < count; r++) {
      const share = rows[r][c] / rows[c][c];
      for (let k = c; k <= count; k++) rows[r][k] -= share * rows[c][k];
    }
  }
  const numbers = new Array<number>(count).fill(0);
  for (let r = count - 1; r >= 0; r--) {
    const known = numbers.reduce((sum, w, k) => (k > r ? sum + rows[r][k] * w : sum), 0);
    numbers[r] = (rows[r][count] - known) / rows[r][r];
  }
  return numbers;
}

/** The square root of the average squared miss. */
export const typicalMiss = (numbers: readonly number[], points: readonly Vec2[]): number =>
  Math.sqrt(points.reduce((sum, [x, y]) => sum + (heightAt(numbers, x) - y) ** 2, 0) / points.length);
