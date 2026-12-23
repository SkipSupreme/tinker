/**
 * The module 3 widgets share this. Angles are in radians, start at the right
 * and grow counterclockwise.
 */
import type { Vec2 } from 'svelte-mafs';
import { gcd } from './algebra';
import { clamp } from './row-vectors';

export const TAU = 2 * Math.PI;

export const onCircle = (angle: number, radius = 1): Vec2 => [radius * Math.cos(angle), radius * Math.sin(angle)];

/**
 * The angle of `p`, counted on from `from` the short way. Dragging past the
 * start keeps counting, so once around is 2π and not 0.
 */
export function follow(from: number, [x, y]: Vec2, low = 0, high = TAU): number {
  const step = Math.atan2(y, x) - from;
  return clamp(from + step - TAU * Math.round(step / TAU), low, high);
}

/** The first of `stops` within `reach` of v, or else v. For spots a thumb has to hit exactly. */
export const catchOn = (v: number, stops: readonly number[], reach: number): number =>
  stops.find((stop) => Math.abs(v - stop) < reach) ?? v;

/** An angle in LaTeX: a fraction of π if it is a multiple of 15°, or else a decimal. */
export function piTex(angle: number): string {
  const n = Math.round((12 * angle) / Math.PI);
  if (Math.abs(angle - (n * Math.PI) / 12) > 1e-9) return angle.toFixed(2);
  if (n === 0) return '0';
  const shared = gcd(n, 12);
  const [top, bottom] = [Math.abs(n) / shared, 12 / shared];
  const pi = `${top === 1 ? '' : top}\\pi`;
  return `${n < 0 ? '-' : ''}${bottom === 1 ? pi : `\\tfrac{${pi}}{${bottom}}`}`;
}

/**
 * a, b and a + b to two decimals, so that the sum on screen is right. Rounding
 * each by itself shows things like 0.74 - 0.24 = 0.49 a quarter of the time.
 * When that happens, the one that was furthest off goes the other way.
 */
export function roundSum(a: number, b: number): [number, number, number] {
  const [exactA, exactB] = [100 * a, 100 * b];
  let [roundA, roundB] = [Math.round(exactA), Math.round(exactB)];
  const total = Math.round(exactA + exactB);
  const off = total - roundA - roundB;
  if (off * (exactA - roundA) > off * (exactB - roundB)) roundA += off;
  else roundB += off;
  return [roundA / 100, roundB / 100, total / 100];
}
