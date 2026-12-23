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
export const buildPath = (samples: readonly Sample[]): string => pieces(samples).map(trace).join(" ");

/** The unbroken stretches of a curve. One that never leaves its first point isn't a stretch. */
export const pieces = (samples: readonly Sample[]): Sample[][] => {
  const runs: Sample[][] = [[]];
  for (const point of samples) {
    if (point.every(Number.isFinite)) runs.at(-1)!.push(point);
    else runs.push([]);
  }
  return runs.filter(([first, ...rest]) => first && rest.some((point) => !sameSpot(point, first)));
};

/** The path through a list of points. */
export const trace = (points: readonly Sample[]): string =>
  points.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x} ${y}`).join(" ");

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

export type StrokeStyle = "solid" | "dashed" | "dotted";

/** Map style token to an SVG stroke-dasharray. Null → no dasharray attr. */
export const dashArrayFor = (style: StrokeStyle): string | null => {
  if (style === "dashed") return "6 6";
  if (style === "dotted") return "2 4";
  return null;
};
