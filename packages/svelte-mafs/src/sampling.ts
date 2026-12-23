import type { NormalizedViewBox } from "./context/coordinate-context.js";

/** A point of a curve, or a gap in it, where one of the two isn't a number. */
export type Sample = readonly [number, number];

export interface SampleOptions {
  readonly domain: readonly [number, number];
  /** The chart it is for. That decides which bends are worth following. */
  readonly view: NormalizedViewBox;
  /**
   * Every piece is halved this often before anyone asks whether it is straight.
   * Without it, a whole wave of sin looks flat, because its ends and its middle
   * are all zero. 4 gives 17 points to begin with.
   */
  readonly minDepth?: number;
  /** And no piece more often than this, or sin(1/x) would never end. */
  readonly maxDepth?: number;
}

/** A piece this close to straight is straight: a 500th of the chart. */
const STRAIGHT = 1 / 500;
/** A bump that doesn't stand out by this much is rounding error. */
const BUMP = STRAIGHT / 100;
/** A value this many charts away is on its way to infinity. Math.tan(Math.PI / 2) is 1.6e16. */
const FAR = 1e9;

/**
 * Points along the curve t → at(t), more of them where it bends. The graph of a
 * function is the curve x → [x, f(x)].
 *
 * Where the curve has no value there is a gap, and both sides are followed right
 * up to it, so 1/x reaches its asymptote and log(x) starts where it starts.
 * Points can also step right over an asymptote, as they do in tan(x). It shows
 * in the smallest piece, where the middle shoots off past both ends by more
 * than a whole chart. On a curve that is only steep, it can't.
 */
export const sample = (
  at: (t: number) => Sample,
  { domain, view: { xMin, xMax, yMin, yMax }, minDepth = 4, maxDepth = 14 }: SampleOptions,
): Sample[] => {
  const size = [xMax - xMin, yMax - yMin] as const;
  const point = (t: number): Sample => {
    const [x, y] = at(t);
    const isNear = Math.abs(x - xMin) <= FAR * size[0] && Math.abs(y - yMin) <= FAR * size[1];
    return isNear ? [x, y] : [x, Number.NaN];
  };
  /** How far the middle sticks out past both ends, in charts. */
  const bump = (from: Sample, middle: Sample, to: Sample) =>
    Math.max(
      ...([0, 1] as const).map((i) => {
        const [low, high] = from[i] < to[i] ? [from[i], to[i]] : [to[i], from[i]];
        return Math.max(middle[i] - high, low - middle[i]) / size[i];
      }),
    );

  const follow = (t0: number, from: Sample, t1: number, to: Sample, depth: number): Sample[] => {
    const half = (t0 + t1) / 2;
    const middle = point(half);
    const values = [from, middle, to].filter(([, y]) => !Number.isNaN(y)).length;

    if (depth >= maxDepth) return [from, bump(from, middle, to) > 1 ? [middle[0], Number.NaN] : middle, to];
    if (depth >= minDepth) {
      const bend = Math.hypot((middle[0] - (from[0] + to[0]) / 2) / size[0], (middle[1] - (from[1] + to[1]) / 2) / size[1]);
      const isStraight = values === 3 && bend < STRAIGHT && bump(from, middle, to) < BUMP;
      if (isStraight || values === 0) return [from, middle, to];
    }
    return [...follow(t0, from, half, middle, depth + 1), ...follow(half, middle, t1, to, depth + 1).slice(1)];
  };

  const [start, end] = domain[0] <= domain[1] ? domain : [domain[1], domain[0]];
  if (start === end) return [point(start)];
  return follow(start, point(start), end, point(end), 0);
};
