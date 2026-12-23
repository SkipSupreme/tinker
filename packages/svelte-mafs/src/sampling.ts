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
/**
 * Where to look before calling a piece straight, besides its middle: one place in each
 * half, as a share of that half. A wave can fit so that its ends and its middle are all
 * the same height. One of these two is then at least 1/15 of the wave's height off that
 * line, however many waves there are, up to 24 in a piece.
 */
const LOOK = [0.815, 0.1225] as const;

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
 * either axis. At an asymptote, as in tan(x), the middle shoots past both ends. At a
 * jump, as in x - floor(x), one half has nearly all of the change. A cliff so steep
 * that no point lands on its side looks the same, and is drawn as a jump.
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
  const isStraight = (t0: number, from: Sample, half: number, middle: Sample, t1: number, to: Sample) =>
    isOnTheWay(from, middle, to, 0.5) &&
    past(from[0], middle[0], to[0]) < NOTHING * size[0] &&
    past(from[1], middle[1], to[1]) < NOTHING * size[1] &&
    isOnTheWay(from, point(t0 + LOOK[0] * (half - t0)), middle, LOOK[0]) &&
    isOnTheWay(middle, point(half + LOOK[1] * (t1 - half)), to, LOOK[1]);
  const isBroken = (from: Sample, middle: Sample, to: Sample, axis: 0 | 1) => {
    const [a, b, c, chart] = [from[axis], middle[axis], to[axis], size[axis]];
    const [before, after] = [Math.abs(b - a) / chart, Math.abs(c - b) / chart];
    const [less, more] = [Math.min(before, after), Math.max(before, after)];
    return more > 5 * STRAIGHT && (past(a, b, c) > NOTHING * chart || more > 50 * less);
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
      if (isEmpty || isStraight(t0, from, half, middle, t1, to)) {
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
