/**
 * The module 7 widgets share this, so they cannot disagree about the convention:
 * vectors are rows and matrices act on the right, as in NumPy. y = x @ A.
 *
 * Row 1 of A is where [1, 0] lands and row 2 is where [0, 1] lands. Most
 * textbooks store the same two landing spots as columns.
 */
import type { Constraint, Vec2 } from 'svelte-mafs';

export type Matrix = readonly [Vec2, Vec2];

/** Every chart in the module is this one: 7.4 by 4.6, with a grid line at each whole number. */
const HALF: Vec2 = [3.7, 2.3];
export const CHART = {
  width: 740,
  height: 460,
  viewBox: { x: [-HALF[0], HALF[0]] as Vec2, y: [-HALF[1], HALF[1]] as Vec2 },
};

/** x @ A: x[0] of row 1 plus x[1] of row 2. */
export const apply = (x: Vec2, [r1, r2]: Matrix): Vec2 => [x[0] * r1[0] + x[1] * r2[0], x[0] * r1[1] + x[1] * r2[1]];

/** A @ B is A first, then B: every row of A goes through B. */
export const times = (a: Matrix, b: Matrix): Matrix => [apply(a[0], b), apply(a[1], b)];

/** Signed area of the parallelogram the rows make. */
export const det = ([[a, b], [c, d]]: Matrix): number => a * d - b * c;

/** Null when A squashes the plane flat, because nothing undoes that. */
export function inverse(m: Matrix): Matrix | null {
  const area = det(m);
  // Handles move in tenths, so a real area is at least 0.01. Less than this is rounding error.
  if (Math.abs(area) < 1e-9) return null;
  const [[a, b], [c, d]] = m;
  return [[d / area, -b / area], [-c / area, a / area]];
}

/** Counterclockwise by `angle`. */
export const rotation = (angle: number): Matrix => [
  [Math.cos(angle), Math.sin(angle)],
  [-Math.sin(angle), Math.cos(angle)],
];

export interface TurnStretchTurn {
  first: number;
  /** Along x, then along y. The second is negative when the matrix flips the plane. */
  stretch: Vec2;
  last: number;
}

/**
 * The SVD of a 2×2 matrix as three moves:
 * A = rotation(first) @ diag(stretch) @ rotation(last).
 */
export function turnStretchTurn([[a, b], [c, d]]: Matrix): TurnStretchTurn {
  // Every 2×2 matrix is a scaled turn plus a scaled flip. These are their sizes and angles.
  const turnSize = Math.hypot(a + d, b - c) / 2;
  const turnAngle = Math.atan2(b - c, a + d);
  const flipSize = Math.hypot(a - d, b + c) / 2;
  const flipAngle = Math.atan2(b + c, a - d);
  return {
    first: (turnAngle - flipAngle) / 2,
    stretch: [turnSize + flipSize, turnSize - flipSize],
    last: (turnAngle + flipAngle) / 2,
  };
}

export interface Eigenline {
  /** How much A stretches it. Negative means it flips. */
  stretch: number;
  /** A unit vector v along it, so v @ A = stretch × v. */
  along: Vec2;
}

/**
 * The directions A does not turn, longest stretch first. Empty for a rotation.
 * With row vectors these are what textbooks call the left eigenvectors of A.
 */
export function eigenlines(m: Matrix): Eigenline[] {
  const [[a, b], [c, d]] = m;
  const middle = (a + d) / 2;
  const gap = middle ** 2 - det(m);
  // Decimals leave two equal stretches a hair apart.
  const areEqual = Math.abs(gap) < 1e-9;
  if (gap < 0 && !areEqual) return [];
  const stretches = areEqual ? [middle] : [middle + Math.sqrt(gap), middle - Math.sqrt(gap)];
  return stretches.map((stretch) => {
    // v @ (A - stretch I) = 0 has to hold in both columns. Solve the one that says more.
    const byFirst: Vec2 = [-c, a - stretch];
    const bySecond: Vec2 = [d - stretch, -b];
    const v = Math.hypot(...byFirst) > Math.hypot(...bySecond) ? byFirst : bySecond;
    const size = Math.hypot(...v);
    // Zero in both columns means A stretches every direction alike.
    return { stretch, along: size === 0 ? [1, 0] : [v[0] / size, v[1] / size] };
  });
}

/** Attributes for a path: the grid lines that run along `row`, one step of `other` apart. */
export function gridAlong(row: Vec2, other: Vec2): { d: string; 'stroke-opacity': number } {
  const size = Math.hypot(...row);
  if (size === 0) return { d: '', 'stroke-opacity': 0 };
  const [x, y] = [row[0] / size, row[1] / size];
  const gap = Math.abs(det([row, other])) / size;
  const flat = gap < 1e-9;
  // Enough lines to fill the chart, whose corners are 4.4 from the middle. A flat plane has just the one.
  const count = flat ? 0 : Math.min(500, Math.ceil(4.4 / gap));
  let d = '';
  for (let k = -count; k <= count; k++) {
    const [cx, cy] = [-y * gap * k, x * gap * k];
    d += `M${cx - 5 * x} ${cy - 5 * y}L${cx + 5 * x} ${cy + 5 * y}`;
  }
  // Lines packed close together fade, or they would fill in as a solid block.
  return { d, 'stroke-opacity': flat ? 0.4 : 0.4 * Math.min(1, gap / 0.25) };
}

/**
 * Props for a `Line.Segment`: the wide, faded bar that measures along an arrow.
 * Rounding can leave a hair where there should be no bar, and round ends would show it as a dot.
 */
export const wideBar = (from: Vec2, to: Vec2, color: string) => ({
  point1: from,
  point2: to,
  color,
  weight: 12,
  opacity: 0.3,
  svg: { 'stroke-linecap': Math.hypot(to[0] - from[0], to[1] - from[1]) < 1e-3 ? 'butt' : 'round' },
});

/** The matrix as LaTeX, for one that holds still. */
export const matrixTex = (m: Matrix): string => `\\begin{bmatrix}${m.map((row) => row.join('&')).join('\\\\')}\\end{bmatrix}`;

/** A number for a readout: a real minus sign, and never -0.0. */
export function fmt(n: number, digits = 1): string {
  // Twelve digits first, so that 0.37499999999999994 rounds the way 0.375 does.
  const size = Math.abs(Number(n.toPrecision(12))).toFixed(digits);
  return n < 0 && Number(size) !== 0 ? `−${size}` : size;
}

/** For the middle of a product, where a bare minus sign would read as subtraction. */
export const factor = (n: number, digits = 1): string => (fmt(n, digits).startsWith('−') ? `(${fmt(n, digits)})` : fmt(n, digits));

export const fmtRow = (row: Vec2, digits = 1): string => `[${fmt(row[0], digits)}, ${fmt(row[1], digits)}]`;

/**
 * Handles move in tenths, so the numbers on screen are exact and add up. They
 * catch on whole numbers, which a thumb could not hit otherwise.
 */
export const tenths = (v: number): number => {
  const whole = Math.round(v);
  return Math.abs(v - whole) < 0.08 ? whole : Math.round(v * 10) / 10;
};

export const clamp = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));

/** Tenths, stopping short of the edge of the chart so the whole handle can be grabbed. */
export const inChart: Constraint = (p) => [clamp(tenths(p[0]), -3.5, 3.5), clamp(tenths(p[1]), -2.1, 2.1)];

/** The same, and keeps the point `other` further along in the chart too. For shapes built from two arrows. */
export const bothInChart = (other: () => Vec2): Constraint => (p) => {
  const [x, y] = other();
  const far = inChart([p[0] + x, p[1] + y]);
  return inChart([far[0] - x, far[1] - y]);
};

export type Segment = readonly [Vec2, Vec2];

/** The sides of a shape, given its corners in order. */
export const sides = (corners: readonly Vec2[]): Segment[] => corners.map((p, k) => [p, corners[(k + 1) % corners.length]]);

/** Where `m` sends the circle of this radius, as short sides. For labels to keep clear of. */
export const outline = (m: Matrix, radius = 1): Segment[] =>
  sides(Array.from({ length: 24 }, (_, k) => apply([radius * Math.cos((k * Math.PI) / 12), radius * Math.sin((k * Math.PI) / 12)], m)));

/** The whole line through the origin and `p`. */
export const lineThrough = (p: Vec2): Segment => [[-9 * p[0], -9 * p[1]], [9 * p[0], 9 * p[1]]];

function distanceTo([a, b]: Segment, p: Vec2): number {
  const along: Vec2 = [b[0] - a[0], b[1] - a[1]];
  const lengthSq = along[0] ** 2 + along[1] ** 2;
  const t = lengthSq === 0 ? 0 : clamp(((p[0] - a[0]) * along[0] + (p[1] - a[1]) * along[1]) / lengthSq, 0, 1);
  return Math.hypot(p[0] - a[0] - t * along[0], p[1] - a[1] - t * along[1]);
}

/** The axes, and the rows of numbers beside them. Labels keep off all four. */
const AXES: readonly Segment[] = [
  [[-9, 0], [9, 0]],
  [[0, -9], [0, 9]],
  // The numbers below and beside them, where a phone puts them.
  ...[-3, -2, -1, 1, 2, 3].flatMap((n): Segment[] => [
    [[n - 0.1, -0.3], [n + 0.1, -0.3]],
    [[-0.3, n], [-0.2, n]],
  ]),
];

interface LabelRoom {
  /** How far from the tip, in chart units. */
  reach?: number;
  /** Half the label's width, for names longer than a letter. */
  half?: number;
}

/** A spot for the name of whatever is at `tip`: the clearest one around it, away from everything in `lines`. */
export function labelSpot(tip: Vec2, lines: readonly Segment[], { reach = 0.5, half = 0 }: LabelRoom = {}): Vec2 {
  const outward = Math.atan2(tip[1], tip[0]);
  let best: Vec2 = tip;
  let bestRoom = -Infinity;
  for (let i = 0; i < 12; i++) {
    const turn = (i * Math.PI) / 6;
    const angle = outward + turn;
    const spot: Vec2 = [tip[0] + (reach + half * Math.abs(Math.cos(angle))) * Math.cos(angle), tip[1] + reach * Math.sin(angle)];
    const across: Vec2[] = half ? [[spot[0] - half, spot[1]], spot, [spot[0] + half, spot[1]]] : [spot];
    const nearest = Math.min(
      ...across.map((p) => Math.min(HALF[0] - Math.abs(p[0]), HALF[1] - Math.abs(p[1]))),
      ...across.flatMap((p) => [...lines, ...AXES].map((line) => distanceTo(line, p))),
    );
    // Past half a unit more room does not help, so prefer pointing outward.
    const room = Math.min(nearest, 0.45) + 0.05 * Math.cos(turn);
    if (room > bestRoom) [best, bestRoom] = [spot, room];
  }
  return best;
}
