/**
 * The module 6 widgets share this: ground seen from above, the way a hiking map
 * draws it. x goes east, y goes north, and the height is f(x, y).
 */
import type { Vec2 } from 'svelte-mafs';

/** f(x, y) = top + xx·x² + xy·x·y + yy·y². It is level at the origin and nowhere else. */
export interface Ground {
  top: number;
  xx: number;
  xy: number;
  yy: number;
}

/** The hill the module walks on: 4 − x² − 2y² + xy. */
export const HILL: Ground = { top: 4, xx: -1, xy: 1, yy: -2 };

export const heightAt = ({ top, xx, xy, yy }: Ground, [x, y]: Vec2): number => top + xx * x * x + xy * x * y + yy * y * y;

/** The slope going east, then the slope going north. That list is the gradient. */
export const slopesAt = ({ xx, xy, yy }: Ground, [x, y]: Vec2): Vec2 => [2 * xx * x + xy * y, xy * x + 2 * yy * y];

/** How far the ground has risen one unit out from the origin in this direction. At r units out it is r² times that. */
export const riseAlong = ({ xx, xy, yy }: Ground, angle: number): number => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return xx * c * c + xy * c * s + yy * s * s;
};

/** Where the ground reaches this height, going out from the origin in this direction. Null if it never does. */
export function placeAt(ground: Ground, height: number, angle: number): Vec2 | null {
  const r = Math.sqrt((height - ground.top) / riseAlong(ground, angle));
  return Number.isFinite(r) ? [r * Math.cos(angle), r * Math.sin(angle)] : null;
}

/**
 * An svg path through every place at this height, up to `reach` from the origin.
 * `place` says where on the chart to draw each one, for a map that is zoomed in.
 */
export function levelLine(ground: Ground, height: number, reach = 9, place = (p: Vec2): Vec2 => p): string {
  let d = '';
  let drawing = false;
  for (let degree = 0; degree <= 360; degree++) {
    const p = placeAt(ground, height, (degree * Math.PI) / 180);
    const near = p !== null && Math.hypot(...p) <= reach;
    if (near) d += (drawing ? 'L' : 'M') + place(p).join(' ');
    drawing = near;
  }
  return d;
}

/** Every multiple of `step` from `low` to `high`. */
export function multiples(step: number, low: number, high: number): number[] {
  const list: number[] = [];
  for (let n = Math.ceil(low / step); n * step <= high; n++) list.push(n * step);
  return list;
}

/** Props for the `<Mafs>` that every map is drawn in. */
export const MAP = { width: 740, height: 460, viewBox: { x: [-2.1, 2.1] as Vec2, y: [-1.305, 1.305] as Vec2 } };

export interface Mark {
  at: Vec2;
  latex: string;
}

/** A line at every whole number, far enough out for every map. */
export const GRID = [-2, -1, 0, 1, 2, 3].map((n) => `M${n} -2V2M-3 ${n}H4`).join('');

/** The numbers along the edges of the map, and the names of the two inputs. */
export const edgeMarks = (x: string, y: string): Mark[] => [
  ...[-1, 0, 1].map((n): Mark => ({ at: [n, -1.2], latex: String(n) })),
  ...[-1, 0, 1].map((n): Mark => ({ at: [-1.94, n], latex: String(n) })),
  { at: [1.8, -1.2], latex: `${x}\\rightarrow` },
  { at: [-1.82, 1.2], latex: `\\uparrow ${y}` },
];

export interface Contour {
  level: number;
  d: string;
  /** How much sun to mix into the ground inside this line, in percent. */
  sun: number;
}

/** Higher ground gets more sun. It stops at 18%, or blue and red lines get hard to see on it in the dark theme. */
export const sunAt = (height: number): number => Math.max(0, 1.6 * (height + 8));

/** Lines 1 apart, lowest first, so each is painted over the one around it. */
export const HILL_LINES: Contour[] = multiples(1, -18, HILL.top - 1).map((level) => ({ level, d: levelLine(HILL, level), sun: sunAt(level) }));

const numberAt = (level: number, degrees: number): Mark => ({ at: placeAt(HILL, level, (degrees * Math.PI) / 180)!, latex: String(level) });
/** In a row out along the hill's long side. */
export const HILL_NUMBERS: Mark[] = [3, 2, 1].map((level) => numberAt(level, 202.5));
