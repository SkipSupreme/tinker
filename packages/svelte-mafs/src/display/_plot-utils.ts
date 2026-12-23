import type { NormalizedViewBox } from "../context/coordinate-context.js";
import type { Sample } from "../sampling.js";
import { sameSpot } from "../vec.js";

/**
 * Build an SVG `d` string from 2-D samples.
 *
 * Uses explicit `M x y L x y` form (no H/V shortcuts) so tests can count
 * segments by regex and so NaN-marker points break the stroke cleanly:
 * a non-finite coordinate flushes the current sub-path and forces the next
 * finite point to emit a fresh `M`.
 *
 * A sub-path that never leaves its first point is dropped. Safari draws the
 * round ends of a stroke with no length in user units, so a 2px line became a
 * disc two units across.
 */
export const buildPath = (samples: readonly Sample[]): string => {
  const runs: Sample[][] = [[]];
  for (const point of samples) {
    if (point.every(Number.isFinite)) runs.at(-1)!.push(point);
    else runs.push([]);
  }
  return runs
    .filter(([first, ...rest]) => first && rest.some((point) => !sameSpot(point, first)))
    .flatMap((run) => run.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x} ${y}`))
    .join(" ");
};

const REACH = 1000;

/**
 * Safari draws nothing at all of a path with a point a billion pixels away, so
 * a curve that shoots up stops a thousand charts out. Gaps stay gaps.
 */
export const withinReach = ({ xMin, xMax, yMin, yMax }: NormalizedViewBox) => {
  const farX = REACH * (xMax - xMin);
  const farY = REACH * (yMax - yMin);
  return (point: Sample): Sample =>
    point.every(Number.isFinite)
      ? [
          Math.max(xMin - farX, Math.min(xMax + farX, point[0])),
          Math.max(yMin - farY, Math.min(yMax + farY, point[1])),
        ]
      : point;
};

/**
 * A tolerance that trades acceptable error (in user-y units) for fewer
 * samples. 500 subdivisions worth of resolution across the visible y-span
 * is imperceptible at any reasonable Mafs size.
 */
export const defaultTolerance = (ySpan: number): number => ySpan / 500;

export type StrokeStyle = "solid" | "dashed" | "dotted";

/** Map style token to an SVG stroke-dasharray. Null → no dasharray attr. */
export const dashArrayFor = (style: StrokeStyle): string | null => {
  if (style === "dashed") return "6 6";
  if (style === "dotted") return "2 4";
  return null;
};

/**
 * Treat values beyond this magnitude as asymptotic. Matches the scalar
 * sampler in ../sampling.ts so both sampling paths break on the same
 * numeric cliff.
 */
const DIVERGENCE_THRESHOLD = 1e10;

const isFinitePoint = (p: readonly [number, number]): boolean =>
  Number.isFinite(p[0]) &&
  Number.isFinite(p[1]) &&
  Math.abs(p[0]) < DIVERGENCE_THRESHOLD &&
  Math.abs(p[1]) < DIVERGENCE_THRESHOLD;

export interface ParametricSampleOptions {
  readonly domain: readonly [number, number];
  /** Chord-distance tolerance in output (x, y) units before subdividing further. */
  readonly tolerance: number;
  readonly maxDepth: number;
  readonly minDepth?: number;
}

/**
 * Adaptive midpoint-subdivision sampler for 2-D parametric curves.
 *
 * Mirrors the scalar sampler's flatness strategy, but measures error as
 * chord distance in (x, y) space so curves with both coordinates changing
 * simultaneously (circles, Lissajous figures) sample densely where needed.
 * NaN or divergent outputs produce a `[NaN, NaN]` marker so buildPath
 * breaks the stroke, and the curve is followed right up to them.
 */
export const sampleParametric = (
  f: (t: number) => readonly [number, number],
  opts: ParametricSampleOptions,
): Array<readonly [number, number]> => {
  let [tMin, tMax] = opts.domain;
  if (tMin > tMax) [tMin, tMax] = [tMax, tMin];
  if (tMin === tMax) return [f(tMin)];

  const { tolerance, maxDepth } = opts;
  const minDepth = opts.minDepth ?? 4;

  const subdivide = (
    tL: number,
    pL: readonly [number, number],
    tR: number,
    pR: readonly [number, number],
    depth: number,
  ): Array<readonly [number, number]> => {
    const tm = (tL + tR) / 2;
    const point = f(tm);
    const pm: readonly [number, number] = isFinitePoint(point) ? point : [Number.NaN, Number.NaN];

    const drawable = [pL, pm, pR].filter(isFinitePoint).length;
    const flat = drawable === 3 && Math.hypot(pm[0] - (pL[0] + pR[0]) / 2, pm[1] - (pL[1] + pR[1]) / 2) < tolerance;

    if (depth >= maxDepth || (depth >= minDepth && (flat || drawable === 0))) {
      return [pL, pm, pR];
    }

    const left = subdivide(tL, pL, tm, pm, depth + 1);
    const right = subdivide(tm, pm, tR, pR, depth + 1);
    return [...left, ...right.slice(1)];
  };

  return subdivide(tMin, f(tMin), tMax, f(tMax), 0);
};
