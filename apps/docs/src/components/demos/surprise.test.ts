import { describe, expect, it } from 'vitest';
import { BITS_PER_NAT, crossEntropy, cutsFor, entropy, FINEST, moveCut, NATS_PER_BIT, pieces, softmax, spread, surprise } from './surprise';

const WEATHER = [1 / 2, 1 / 4, 1 / 8, 1 / 8];

describe('surprise', () => {
  it('counts heads in a row', () => {
    expect([1, 1 / 2, 1 / 4, 1 / 8].map(surprise)).toEqual([0, 1, 2, 3]);
    expect(Object.is(surprise(1), 0)).toBe(true);
    expect(surprise(0)).toBe(Infinity);
  });

  it('averages to the entropy', () => {
    expect(entropy(WEATHER)).toBe(1.75);
    expect(entropy([1 / 4, 1 / 4, 1 / 4, 1 / 4])).toBe(2);
    expect(entropy([1, 0, 0, 0])).toBe(0);
  });

  it('converts between units', () => {
    expect(3 * NATS_PER_BIT).toBeCloseTo(2.079, 3);
    expect(1.79 * BITS_PER_NAT).toBeCloseTo(2.582, 3);
  });
});

describe('a wrong model', () => {
  it('costs more than the entropy, and swapping the two costs something else', () => {
    const coin = [0.5, 0.5];
    const bent = [0.9, 0.1];
    expect(crossEntropy(coin, bent)).toBeCloseTo(1.737, 3);
    expect(crossEntropy(coin, bent) - entropy(coin)).toBeCloseTo(0.737, 3);
    expect(crossEntropy(bent, coin) - entropy(bent)).toBeCloseTo(0.531, 3);
  });

  it('is infinite only when something happens that it ruled out', () => {
    const neverSnows = [0.5, 0.3, 0.2, 0];
    expect(crossEntropy(WEATHER, neverSnows)).toBe(Infinity);
    expect(crossEntropy(neverSnows, WEATHER)).toBeCloseTo(1.7, 12);
    expect(crossEntropy(neverSnows, neverSnows)).toBeCloseTo(1.485, 3);
  });
});

it('turns scores into probabilities, and only the gaps between scores count', () => {
  const p = softmax([2, 0, 1]);
  expect(p.map((x) => x.toFixed(3))).toEqual(['0.665', '0.090', '0.245']);
  softmax([1002, 1000, 1001]).forEach((x, i) => expect(x).toBeCloseTo(p[i], 12));
});

describe('a strip cut into chances', () => {
  it('goes there and back', () => {
    expect(cutsFor(WEATHER)).toEqual([20, 30, 35]);
    expect(pieces([20, 30, 35])).toEqual(WEATHER);
  });

  it('pushes other cuts along, so nothing gets stuck', () => {
    expect(moveCut([20, 30, 35], 0, 1)).toEqual([FINEST, FINEST, FINEST]);
    expect(moveCut([40, 40, 40], 2, 0.5)).toEqual([20, 20, 20]);
    expect(moveCut([20, 30, 35], 1, 0.6)).toEqual([20, 24, 35]);
    expect(pieces(moveCut([20, 30, 35], 0, 1))).toEqual([1, 0, 0, 0]);
  });
});

describe('labels', () => {
  it('stay put when there is room', () => {
    expect(spread([10, 50, 90], 20, 0, 100)).toEqual([10, 50, 90]);
  });

  it('make room evenly, and stay inside', () => {
    expect(spread([50, 50], 20, 0, 100)).toEqual([40, 60]);
    const at = spread([98, 99, 100], 20, 0, 100);
    expect(at).toEqual([60, 80, 100]);
  });
});
