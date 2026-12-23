import type { Vec2 } from 'svelte-mafs';
import { expect, it } from 'vitest';
import { CORNERS, GATES, PLANE, biasOf, carry, clip, nameSpot, turn, zAt, type Neuron } from './neurons';

const tenth = (v: number) => Math.round(v * 10) / 10;
const inTenths = (v: number) => expect(v).toBeCloseTo(tenth(v), 12);

/** Neurons all over the chart, the way a learner leaves them. */
function* everywhere(): Generator<Neuron> {
  for (let x = -1.1; x < 2.65; x += 0.4) for (let y = -0.6; y < 1.75; y += 0.4)
    for (let turned = 0; turned < 16; turned++) for (const long of [0.5, 1.2, 2.5]) {
      const w: Vec2 = [tenth(long * Math.cos((turned * Math.PI) / 8)), tenth(long * Math.sin((turned * Math.PI) / 8))];
      const [tx, ty] = carry(() => w)([x, y]);
      yield { tail: [tx, ty], w };
    }
}

it('reads the three numbers off the arrow', () => {
  const and: Neuron = { tail: [1, 0.5], w: [1, 1] };
  expect(biasOf(and)).toBe(-1.5);
  expect(CORNERS.map((at) => zAt(and, at))).toEqual([-1.5, -0.5, -0.5, 0.5]);
});

it('never tells the two totals of XOR apart', () => {
  for (const n of everywhere()) {
    const total = (wants: number) => CORNERS.reduce((sum, at, i) => (GATES.XOR[i] === wants ? sum + zAt(n, at) : sum), 0);
    expect(total(1)).toBeCloseTo(total(0), 9);
  }
});

it('carries an arrow without letting either end out of the chart', () => {
  for (const w of [[1.2, 0.2], [-0.7, 1.1], [0.4, -2]] as Vec2[]) for (const to of [[-9, -9], [9, -9], [9, 9], [-9, 9], [0.53, 0.41]] as Vec2[]) {
    const tail = carry(() => w)(to);
    for (const [x, y] of [tail, [tail[0] + w[0], tail[1] + w[1]]]) {
      expect(x).toBeGreaterThan(PLANE.x[0] + 0.15);
      expect(x).toBeLessThan(PLANE.x[1] - 0.15);
      expect(y).toBeGreaterThan(PLANE.y[0] + 0.15);
      expect(y).toBeLessThan(PLANE.y[1] - 0.15);
    }
    tail.forEach(inTenths);
  }
});

it('stops the tip short of the tail, where the line would have no direction', () => {
  const n: Neuron = { tail: [0.5, 0.5], w: [0.9, 0] };
  expect(turn(() => n)([0.6, 0.5])).toEqual([1.4, 0.5]);
  expect(turn(() => n)([0.5, 1.2])).toEqual([0.5, 1.2]);
});

it('cuts a square along a slanted line', () => {
  expect(clip([[0, 0], [1, 0], [1, 1], [0, 1]], ([x, y]) => x + y - 1.5)).toEqual([[1, 0.5], [1, 1], [0.5, 1]]);
});

it('writes the name of an arrow inside the chart and beside the dots', () => {
  for (const n of everywhere()) {
    const [x, y] = nameSpot(n);
    expect(Math.min(x - PLANE.x[0], PLANE.x[1] - x, y - PLANE.y[0], PLANE.y[1] - y)).toBeGreaterThan(0.13);
    for (const [cx, cy] of CORNERS) expect(Math.hypot(x - cx, y - cy)).toBeGreaterThan(0.18);
  }
});
