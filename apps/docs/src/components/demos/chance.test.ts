import { describe, expect, it } from 'vitest';
import { seededRng } from '../../lib/m18/engine/rng';
import { EDGE, areaUnder, bell, countPairs, covariance, diceTotals, hundredths, mean, pick, runningTotals, shares, spread, writeWord } from './chance';

const NAMES = ['emma', 'olivia', 'noah', 'liam', 'ava', 'sophia', 'mason', 'isabella'];
const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('hundredths', () => {
  it('always add up to 1', () => {
    const next = seededRng('weights');
    for (let i = 0; i < 500; i++) {
      const p = hundredths([next(), next(), next(), next(), next()]);
      expect(total(p.map((x) => Math.round(100 * x)))).toBe(100);
    }
  });

  it('give the odd one to whoever lost the most', () => {
    expect(hundredths([1, 1, 1])).toEqual([0.34, 0.33, 0.33]);
    expect(hundredths([0.1, 0.35, 0.25, 0.2, 0.1])).toEqual([0.1, 0.35, 0.25, 0.2, 0.1]);
    expect(hundredths([0, 1, 0])).toEqual([0, 1, 0]);
  });
});

describe('pick', () => {
  const p = [0.1, 0.35, 0.25, 0.2, 0.1];

  it('lands on the first running total above the throw', () => {
    expect(runningTotals(p)).toEqual([0.1, 0.45, 0.7, 0.9, 1]);
    expect([0, 0.09, 0.1, 0.44, 0.45, 0.7, 0.899, 0.9, 0.999].map((u) => pick(p, u))).toEqual([0, 0, 1, 1, 2, 3, 3, 4, 4]);
  });

  it("agrees with the lessons' questions", () => {
    expect(pick([0.2, 0.3, 0.5], 0.45)).toBe(1);
    expect(pick([0.1, 0.5, 0.4], 0.65)).toBe(2);
  });

  it('never picks something with no chance, even when the throw is exactly 0', () => {
    expect(pick([0, 0.5, 0.5], 0)).toBe(1);
  });

  it('picks each one as often as its chance says', () => {
    const dice = seededRng('tinker');
    const counts = p.map(() => 0);
    for (let i = 0; i < 100_000; i++) counts[pick(p, dice())]++;
    counts.forEach((n, i) => expect(n / 100_000).toBeCloseTo(p[i], 2));
  });
});

describe('mean, spread and covariance', () => {
  it('weigh each value by its chance', () => {
    expect(mean([0, 1, 2], [0.1, 0.5, 0.4])).toBeCloseTo(1.3, 12);
    expect(spread([0, 1], [0.7, 0.3]) ** 2).toBeCloseTo(0.21, 12);
    expect(spread([0, 1, 2, 3, 4], [0.5, 0, 0, 0, 0.5])).toBe(2);
  });

  it('divide by n, not n - 1', () => {
    expect(covariance([0, 1, 2], [1, 1, 4])).toBeCloseTo(1, 12);
    expect(spread([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2, 12);
  });

  it('see nothing in an arch', () => {
    const xs = [-3, -2, -1, 1, 2, 3];
    expect(covariance(xs, xs.map((x) => x * x))).toBeCloseTo(0, 12);
  });
});

describe('the bell', () => {
  it('has an area of 1 however high it is', () => {
    for (const wide of [0.02, 0.2, 1, 3]) expect(areaUnder((x) => bell(x, 1, wide), 1 - 9 * wide, 1 + 9 * wide)).toBeCloseTo(1, 9);
    expect(bell(0, 0, 0.02)).toBeCloseTo(19.947, 3);
  });

  it('holds 68% within one standard deviation and 95% within two', () => {
    expect(areaUnder(bell, -1, 1)).toBeCloseTo(0.6827, 4);
    expect(areaUnder(bell, -2, 2)).toBeCloseTo(0.9545, 4);
    expect(areaUnder(bell, 0.7, 0.7)).toBe(0);
  });
});

describe('diceTotals', () => {
  it('counts the ways two dice can land', () => {
    expect(diceTotals(2).map((p) => Math.round(36 * p))).toEqual([1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1]);
  });

  it('gives averages that sit at 3.5 and close in like one over the root of n', () => {
    for (const n of [1, 4, 9, 36]) {
      const chances = diceTotals(n);
      const averages = chances.map((_, i) => (n + i) / n);
      expect(total(chances)).toBeCloseTo(1, 12);
      expect(mean(averages, chances)).toBeCloseTo(3.5, 10);
      expect(spread(averages, chances)).toBeCloseTo(Math.sqrt(35 / 12 / n), 10);
    }
  });
});

describe('the model made of counting', () => {
  const rows = countPairs(NAMES);

  it('counts what follows what, with the end of a name first', () => {
    expect(rows.get('a')).toEqual({ letters: [EDGE, 'b', 'h', 'm', 's', 'v'], counts: [5, 1, 1, 1, 1, 1] });
    expect(rows.get(EDGE)!.counts).toEqual([1, 1, 1, 1, 1, 1, 1, 1]);
    expect(shares(rows.get('l')!.counts)).toEqual([0.25, 0.5, 0.25]);
  });

  it('only writes pairs it has seen', () => {
    const dice = seededRng('names');
    for (let i = 0; i < 500; i++) {
      const word = [EDGE, ...writeWord(rows, dice), EDGE];
      word.slice(1).forEach((next, k) => expect(rows.get(word[k])!.letters).toContain(next));
    }
  });

  it('writes the same names from the same seed', () => {
    const five = (seed: string) => {
      const dice = seededRng(seed);
      return Array.from({ length: 5 }, () => writeWord(rows, dice));
    };
    expect(five('hamlet')).toEqual(five('hamlet'));
    expect(five('hamlet')).not.toEqual(five('hamlex'));
  });
});
