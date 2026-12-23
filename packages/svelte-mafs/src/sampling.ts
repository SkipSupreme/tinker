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
/** What doesn't stand out by this much is rounding error. */
const NOTHING = STRAIGHT / 100;
/** A value this many charts away is on its way to infinity. Math.tan(Math.PI / 2) is 1.6e16. */
const FAR = 1e9;
/** Where to look once more before calling a piece straight. No wave repeats at the golden section of every piece. */
const GOLDEN = (3 - Math.sqrt(5)) / 2;

/** How far b lies past both a and c, whichever way that is. Negative if it lies between them. */
const past = (a: number, b: number, c: number): number => Math.max(b - Math.max(a, c), Math.min(a, c) - b);

/**
 * Points along the curve t → at(t), more of them where it bends. The graph of a
 * function is the curve x → [x, f(x)].
 *
 * Where the curve has no value there is a gap, and both sides are followed right
 * up to it, so 1/x reaches its asymptote and log(x) starts where it starts.
 *
 * Points can also step right over a break. That shows in the smallest pieces, on
 * either axis. At an asymptote, as in tan(x), the middle shoots past both ends and
 * the next point is more than a chart away. At a jump, as in the steps of floor(x),
 * one half is flat and all the change is in the other. A cliff so steep that no
 * point lands on its side looks the same, and is drawn as a jump.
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
  /** Whether b lies on the line from a to c, this share of the way along. */
  const isOnTheWay = (a: Sample, b: Sample, c: Sample, share: number) =>
    Math.hypot((b[0] - a[0] - share * (c[0] - a[0])) / size[0], (b[1] - a[1] - share * (c[1] - a[1])) / size[1]) < STRAIGHT;
  const isStraight = (t0: number, from: Sample, middle: Sample, t1: number, to: Sample) =>
    isOnTheWay(from, middle, to, 0.5) &&
    past(from[0], middle[0], to[0]) < NOTHING * size[0] &&
    past(from[1], middle[1], to[1]) < NOTHING * size[1] &&
    isOnTheWay(from, point(t0 + GOLDEN * (t1 - t0)), middle, 2 * GOLDEN);
  const isBroken = (from: Sample, middle: Sample, to: Sample, axis: 0 | 1) => {
    const [a, b, c, chart] = [from[axis], middle[axis], to[axis], size[axis]];
    const [before, after] = [Math.abs(b - a) / chart, Math.abs(c - b) / chart];
    if (past(a, b, c) > NOTHING * chart) return Math.max(before, after) > 1;
    return Math.min(before, after) < NOTHING && Math.max(before, after) > 5 * STRAIGHT;
  };

  const [start, end] = domain[0] <= domain[1] ? domain : [domain[1], domain[0]];
  const first = point(start);
  const points = [first];
  if (start === end) return points;

  /** Adds everything after `from`, `to` included. */
  const follow = (t0: number, from: Sample, t1: number, to: Sample, depth: number): void => {
    const half = (t0 + t1) / 2;
    const middle = point(half);
    if (depth >= maxDepth) {
      points.push(isBroken(from, middle, to, 0) || isBroken(from, middle, to, 1) ? [middle[0], Number.NaN] : middle, to);
      return;
    }
    if (depth >= minDepth) {
      const isEmpty = Number.isNaN(from[1]) && Number.isNaN(middle[1]) && Number.isNaN(to[1]);
      if (isEmpty || isStraight(t0, from, middle, t1, to)) {
        points.push(middle, to);
        return;
      }
    }
    follow(t0, from, half, middle, depth + 1);
    follow(half, middle, t1, to, depth + 1);
  };
  follow(start, first, end, point(end), 0);
  return points;
};
