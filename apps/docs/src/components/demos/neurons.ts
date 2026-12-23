/**
 * PerceptronLine and XorPlayground share this. A neuron is drawn as its weights,
 * an arrow w, standing at right angles on its line. The line is where z = 0, and
 * the arrow points to the side where z is positive.
 */
import type { Constraint, Vec2 } from 'svelte-mafs';
import { tenths } from './row-vectors';

export interface Neuron {
  /** A point on the line, where the arrow starts. */
  tail: Vec2;
  w: Vec2;
}

/** Everything a logic gate can be asked. */
export const CORNERS: readonly Vec2[] = [[0, 0], [0, 1], [1, 0], [1, 1]];

/** The answer each gate wants at each of the CORNERS. */
export const GATES = { AND: [0, 0, 0, 1], OR: [0, 1, 1, 1], XOR: [0, 1, 1, 0] } as const;

/** Both charts of inputs are this one, 41 by 27, so a line looks the same in either. */
export const PLANE = { x: [-1.3, 2.8] as Vec2, y: [-0.8, 1.9] as Vec2 };
export const PLANE_CORNERS: Vec2[] = [[PLANE.x[0], PLANE.y[0]], [PLANE.x[1], PLANE.y[0]], [PLANE.x[1], PLANE.y[1]], [PLANE.x[0], PLANE.y[1]]];

/** Handles move in tenths, so everything worked out from them is exact in hundredths. */
export const hundredths = (v: number): number => Math.round(v * 100) / 100;

export const zAt = ({ tail, w }: Neuron, [x1, x2]: Vec2): number => hundredths(w[0] * (x1 - tail[0]) + w[1] * (x2 - tail[1]));

/** z at [0, 0] is b, because the weights have nothing to multiply there. */
export const biasOf = (n: Neuron): number => zAt(n, [0, 0]);

/** The part of a shape where f is at least 0, for an f that makes flat slopes. */
export function clip(shape: readonly Vec2[], f: (p: Vec2) => number): Vec2[] {
  return shape.flatMap((p, i) => {
    const q = shape[(i + 1) % shape.length];
    const [a, b] = [f(p), f(q)];
    const kept: Vec2[] = a >= 0 ? [p] : [];
    if ((a >= 0) === (b >= 0)) return kept;
    const t = a / (a - b);
    return [...kept, [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]];
  });
}

const clamp = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));

const MARGIN = 0.2;
const inPlane: Constraint = ([x, y]) => [
  clamp(tenths(x), PLANE.x[0] + MARGIN, PLANE.x[1] - MARGIN),
  clamp(tenths(y), PLANE.y[0] + MARGIN, PLANE.y[1] - MARGIN),
];

/** For the tail: the arrow comes along, and both of its ends stay in the chart. */
export const carry = (w: () => Vec2): Constraint => ([x, y]) => {
  const [w1, w2] = w();
  const tip = inPlane([x + w1, y + w2]);
  return inPlane([tip[0] - w1, tip[1] - w2]);
};

/** For the tip: an arrow with no length would have no line, so it stops short of the tail. */
export const turn = (neuron: () => Neuron): Constraint => (p) => {
  const { tail, w } = neuron();
  const tip = inPlane(p);
  return Math.hypot(tip[0] - tail[0], tip[1] - tail[1]) < 0.4 ? [tail[0] + w[0], tail[1] + w[1]] : tip;
};

/** The numbers and names on the axes. */
const WRITTEN: readonly Vec2[] = [[1, -0.34], [-0.34, 1], [2.6, -0.22], [-0.27, 1.7]];

/** Where to write an arrow's name: past the tip, or beside it, or beside the arrow. The first with room, in that order. */
export function nameSpot({ tail, w }: Neuron): Vec2 {
  const size = Math.hypot(...w);
  const [ax, ay] = [w[0] / size, w[1] / size];
  const tip: Vec2 = [tail[0] + w[0], tail[1] + w[1]];
  /** So far along the arrow from its tip, and so far to the left of it. */
  const spots = ([[0.28, 0], [-0.1, 0.27], [-0.1, -0.27], [-0.3, 0.24], [-0.3, -0.24], [-0.5, 0.24], [-0.5, -0.24]] as const).map(([on, left]): Vec2 => [on * ax - left * ay, on * ay + left * ax]);
  const room = ([x, y]: Vec2) => Math.min(
    x - PLANE.x[0], PLANE.x[1] - x, y - PLANE.y[0], PLANE.y[1] - y,
    ...[...CORNERS, ...WRITTEN].map((c) => Math.hypot(x - c[0], y - c[1]) - 0.1),
  );
  const placed = spots.map(([dx, dy]): Vec2 => [tip[0] + dx, tip[1] + dy]);
  return placed.find((p) => room(p) > 0.14) ?? placed.reduce((a, b) => (room(b) > room(a) ? b : a));
}
