/**
 * A stack of layers with random weights, run forward and then backward for real.
 * VarianceFanOut asks how big the weights should be at the start, and
 * ResidualGradientFlow what a shortcut around every layer does.
 */
import { fillNormal, seededRng } from '../../lib/m18/engine/rng';

/** Numbers in every layer. */
export const WIDTH = 100;
/** Inputs that go through together. */
const BATCH = 8;

export type Bend = 'none' | 'ReLU' | 'tanh';
/** Each one gets its input and what it made of it, because that is the cheapest way to the slope. */
const BENDS: Record<Bend, { f: (z: number) => number; slope: (z: number, out: number) => number }> = {
  none: { f: (z) => z, slope: () => 1 },
  ReLU: { f: (z) => Math.max(0, z), slope: (z) => (z > 0 ? 1 : 0) },
  tanh: { f: Math.tanh, slope: (_, out) => 1 - out * out },
};

export interface Stack {
  layers: number;
  /** The standard deviation the weights are drawn with. */
  spread: number;
  bend?: Bend;
  /** LayerNorm in front of every layer. */
  norm?: boolean;
  /** Add what went into a layer to what comes out of it. */
  shortcut?: boolean;
}

export interface Sizes {
  /** How big the numbers typically are: going in, then after each layer. */
  forward: number[];
  /** How big the slopes of the loss typically are in the same places. The last one is 1, and the rest are measured against it. */
  backward: number[];
}

const rootMeanSquare = (xs: Float64Array) => Math.sqrt(xs.reduce((sum, x) => sum + x * x, 0) / xs.length);

const kept = new Map<string, Float64Array>();
/** The same draws every time, so a slider stretches one set of weights and doesn't deal a new one. */
function draws(name: string, count: number): Float64Array {
  let found = kept.get(name);
  if (!found) {
    const fresh = new Float32Array(count);
    fillNormal(fresh, 1, seededRng(name));
    kept.set(name, (found = Float64Array.from(fresh)));
  }
  return found;
}

/** `top` is the slope of the loss at the very end, one for every number that comes out. */
export function runStack({ layers, spread, bend = 'none', norm = false, shortcut = false }: Stack, input = draws('input', BATCH * WIDTH), top = draws('top', BATCH * WIDTH)): { sizes: Sizes; out: Float64Array; back: Float64Array } {
  const { f, slope } = BENDS[bend];
  const rows = input.length / WIDTH;
  const weights = Array.from({ length: layers }, (_, l) => draws(`layers ${l}`, WIDTH * WIDTH));
  const inside: { given: Float64Array; z: Float64Array; made: Float64Array; shrink: Float64Array }[] = [];

  let x = input;
  const forward = [rootMeanSquare(x)];
  for (const w of weights) {
    const given = x.slice();
    const z = new Float64Array(x.length);
    const made = new Float64Array(x.length);
    const next = new Float64Array(x.length);
    const shrink = new Float64Array(rows).fill(1);
    for (let r = 0; r < x.length; r += WIDTH) {
      if (norm) shrink[r / WIDTH] = normalize(given.subarray(r, r + WIDTH));
      for (let i = 0; i < WIDTH; i++) {
        const g = spread * given[r + i];
        for (let j = 0; j < WIDTH; j++) z[r + j] += g * w[i * WIDTH + j];
      }
      for (let j = r; j < r + WIDTH; j++) {
        made[j] = f(z[j]);
        next[j] = made[j] + (shortcut ? x[j] : 0);
      }
    }
    inside.push({ given, z, made, shrink });
    x = next;
    forward.push(rootMeanSquare(x));
  }

  let d = top;
  const backward = [rootMeanSquare(d)];
  for (let l = layers - 1; l >= 0; l--) {
    const { given, z, made, shrink } = inside[l];
    const w = weights[l];
    const next = new Float64Array(d.length);
    const atSum = d.map((v, i) => v * slope(z[i], made[i]));
    for (let r = 0; r < d.length; r += WIDTH) {
      const row = next.subarray(r, r + WIDTH);
      for (let i = 0; i < WIDTH; i++) {
        let sum = 0;
        for (let j = 0; j < WIDTH; j++) sum += atSum[r + j] * w[i * WIDTH + j];
        row[i] = spread * sum;
      }
      if (norm) backThroughNorm(row, given.subarray(r, r + WIDTH), shrink[r / WIDTH]);
      if (shortcut) for (let i = 0; i < WIDTH; i++) row[i] += d[r + i];
    }
    d = next;
    backward.unshift(rootMeanSquare(d));
  }
  const last = backward[layers];
  return { sizes: { forward, backward: backward.map((size) => size / last) }, out: x, back: d };
}

/** Subtracts the mean and divides by the standard deviation, in place. Gives back what it multiplied by. */
function normalize(row: Float64Array): number {
  const mean = row.reduce((sum, v) => sum + v, 0) / row.length;
  const variance = row.reduce((sum, v) => sum + (v - mean) ** 2, 0) / row.length;
  const shrink = 1 / Math.sqrt(variance + 1e-30);
  row.forEach((v, i) => (row[i] = shrink * (v - mean)));
  return shrink;
}

/** The same step backward. `made` is what the norm handed on. */
function backThroughNorm(slopes: Float64Array, made: Float64Array, shrink: number): void {
  const mean = slopes.reduce((sum, d) => sum + d, 0) / slopes.length;
  const lean = slopes.reduce((sum, d, i) => sum + d * made[i], 0) / slopes.length;
  slopes.forEach((d, i) => (slopes[i] = shrink * (d - mean - made[i] * lean)));
}

export const sizesOf = (stack: Stack): Sizes => runStack(stack).sizes;

/** What one layer multiplies by, on average, if they all did the same. */
export const perLayer = (sizes: readonly number[]): number => (sizes[sizes.length - 1] / sizes[0]) ** (1 / (sizes.length - 1));
