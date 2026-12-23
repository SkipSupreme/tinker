import { describe, expect, it } from 'vitest';
import { fitCurve, heightAt, tenPoints, typicalMiss } from './curve-fit';

const draws = Array.from({ length: 60 }, (_, k) => tenPoints(`draw ${k}`));
const middle = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];

describe('fitCurve', () => {
  it('finds a curve it can match exactly', () => {
    const points = [-1, -0.4, 0.1, 0.7, 1].map((x): [number, number] => [x, 2 - x + 3 * x * x]);
    const numbers = fitCurve(points, 3);
    [2, -1, 3].forEach((w, k) => expect(numbers[k]).toBeCloseTo(w, 9));
  });

  it('goes through all ten points when it has ten numbers', () => {
    for (const { seen } of draws) expect(typicalMiss(fitCurve(seen, 10), seen)).toBeLessThan(1e-6);
  });

  it('never misses the points it saw by more when it gets another number', () => {
    for (const { seen } of draws) {
      const misses = Array.from({ length: 10 }, (_, k) => typicalMiss(fitCurve(seen, k + 1), seen));
      for (let k = 1; k < 10; k++) expect(misses[k]).toBeLessThanOrEqual(misses[k - 1] + 1e-9);
    }
  });

  it('is at the bottom: nudging any number makes the total worse, with or without the pull', () => {
    for (const pull of [0, 0.01, 1]) {
      const { seen } = draws[0];
      const numbers = fitCurve(seen, 5, pull);
      const total = (w: number[]) => typicalMiss(w, seen) ** 2 + (pull / 2) * w.reduce((sum, v) => sum + v * v, 0);
      for (let k = 0; k < 5; k++) for (const nudge of [-0.01, 0.01]) expect(total(numbers.map((w, i) => (i === k ? w + nudge : w)))).toBeGreaterThan(total(numbers));
    }
  });

  // The lessons say all of this.
  it('does worse on new points with ten numbers than with three, and a small pull repairs it', () => {
    const missOn = (count: number, pull = 0) => middle(draws.map((d) => typicalMiss(fitCurve(d.seen, count, pull), d.fresh)));
    expect(missOn(10)).toBeGreaterThan(2 * missOn(3));
    expect(missOn(10, 0.01)).toBeLessThan(1.1 * missOn(3));
    const biggest = (pull: number) => middle(draws.map((d) => Math.max(...fitCurve(d.seen, 10, pull).map(Math.abs))));
    expect(biggest(0)).toBeGreaterThan(100);
    expect(biggest(0.01)).toBeLessThan(2);
  });
});

it('heightAt adds up the powers', () => {
  expect(heightAt([1, 2, 3], 2)).toBe(17);
});
