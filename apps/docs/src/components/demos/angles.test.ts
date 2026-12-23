import { describe, expect, it } from 'vitest';
import { catchOn, follow, onCircle, piTex, roundSum, TAU } from './angles';

const PI = Math.PI;

describe('following a point around the circle', () => {
  it('starts at the right and goes counterclockwise', () => {
    expect(follow(0, onCircle(1))).toBeCloseTo(1, 12);
    expect(onCircle(PI / 2)[1]).toBe(1);
  });

  it('counts a full turn as 2π, and stops there', () => {
    let angle = 0;
    for (let i = 0; i <= 700; i++) angle = follow(angle, onCircle(i / 100, 2.5));
    expect(angle).toBe(TAU);
  });

  it('stops at 0 going the other way', () => {
    expect(follow(0.2, onCircle(-0.3))).toBe(0);
  });

  it('goes on into a second lap when it is allowed to', () => {
    let angle = 0;
    for (let i = 0; i <= 90; i++) angle = follow(angle, onCircle(i / 10), 0, 2 * TAU);
    expect(angle).toBeCloseTo(9, 9);
  });
});

it('catches on a stop, and leaves everything else alone', () => {
  expect(catchOn(3.13, [0, PI], 0.03)).toBe(PI);
  expect(catchOn(3, [0, PI], 0.03)).toBe(3);
});

it('writes the angles people use as fractions of π', () => {
  expect([0, PI, -PI, 2 * PI, PI / 6, (3 * PI) / 4, (-5 * PI) / 3, 1.25].map(piTex)).toEqual([
    '0', '\\pi', '-\\pi', '2\\pi', '\\tfrac{\\pi}{6}', '\\tfrac{3\\pi}{4}', '-\\tfrac{5\\pi}{3}', '1.25',
  ]);
});

it('rounds a sum so that it adds up on screen', () => {
  // Rounded one at a time, this one reads 0.74 - 0.25 = 0.50.
  expect(roundSum(0.7449, -0.2453)).toEqual([0.75, -0.25, 0.5]);
  expect(roundSum(0.5, 0.25)).toEqual([0.5, 0.25, 0.75]);
  for (let i = 0; i < 2000; i++) {
    const [a, b] = [Math.sin(i), 2 * Math.cos(3 * i)];
    const [ra, rb, total] = roundSum(a, b);
    expect(ra + rb).toBeCloseTo(total, 9);
    expect(Math.abs(total - (a + b))).toBeLessThan(0.00501);
    expect(Math.max(Math.abs(ra - a), Math.abs(rb - b))).toBeLessThan(0.0076);
  }
});
