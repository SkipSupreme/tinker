import { describe, expect, it } from 'vitest';
import { WIDTH, perLayer, runStack, sizesOf, type Stack } from './deep-stack';

const near = (value: number, wanted: number, share: number) => {
  expect(value / wanted).toBeGreaterThan(1 - share);
  expect(value / wanted).toBeLessThan(1 + share);
};
const back = (sizes: number[]) => perLayer([...sizes].reverse());

describe('going forward', () => {
  it('multiplies the size by spread times the root of the width', () => {
    for (const spread of [0.02, 0.05, 0.1, 0.2, 0.3]) near(perLayer(sizesOf({ layers: 10, spread }).forward), spread * Math.sqrt(WIDTH), 0.06);
  });

  it('loses half the square to a ReLU', () => {
    for (const spread of [0.05, 0.1, 0.14, 0.3]) near(perLayer(sizesOf({ layers: 10, spread, bend: 'ReLU' }).forward), spread * Math.sqrt(WIDTH / 2), 0.1);
  });

  it('stays put behind a LayerNorm, whatever the spread', () => {
    for (const spread of [0.01, 0.1, 0.3]) for (const size of sizesOf({ layers: 10, spread, norm: true }).forward.slice(1)) near(size, spread * Math.sqrt(WIDTH), 0.1);
  });

  it('grows with every shortcut, and only slowly with a LayerNorm as well', () => {
    const spread = 0.1;
    near(perLayer(sizesOf({ layers: 20, spread, shortcut: true }).forward), Math.SQRT2, 0.05);
    const { forward } = sizesOf({ layers: 20, spread, shortcut: true, norm: true });
    near(forward[20], Math.sqrt(1 + 20), 0.12);
  });
});

describe('going backward', () => {
  // The slopes along any direction have to agree with a small step in that direction.
  const stacks: Stack[] = [
    { layers: 3, spread: 0.1 },
    { layers: 3, spread: 0.14, bend: 'ReLU' },
    { layers: 3, spread: 0.3, bend: 'tanh' },
    { layers: 3, spread: 0.1, bend: 'ReLU', shortcut: true },
    { layers: 3, spread: 0.2, bend: 'tanh', norm: true },
    { layers: 3, spread: 0.1, bend: 'ReLU', norm: true, shortcut: true },
  ];
  it.each(stacks)('gives the true slopes for %o', (stack) => {
    const wave = (k: number) => Float64Array.from({ length: WIDTH }, (_, i) => Math.sin(k * i + k));
    const [input, top, way] = [wave(1.7), wave(2.3), wave(0.9)];
    const loss = (x: Float64Array) => runStack(stack, x, top).out.reduce((sum, v, i) => sum + v * top[i], 0);
    const h = 1e-6;
    const measured = (loss(input.map((x, i) => x + h * way[i])) - loss(input.map((x, i) => x - h * way[i]))) / (2 * h);
    const slopes = runStack(stack, input, top).back;
    near(slopes.reduce((sum, d, i) => sum + d * way[i], 0), measured, 1e-4);
  });

  it('multiplies by the same factor as going forward', () => {
    near(back(sizesOf({ layers: 10, spread: 0.05 }).backward), 0.5, 0.06);
    near(back(sizesOf({ layers: 10, spread: 0.2, bend: 'ReLU' }).backward), 0.2 * Math.sqrt(WIDTH / 2), 0.1);
  });

  // The lesson used to say that it vanishes here.
  it('blows up through a tanh with huge weights, though most of its slopes are flat', () => {
    const { forward, backward } = sizesOf({ layers: 10, spread: 1, bend: 'tanh' });
    expect(forward[10]).toBeLessThan(1);
    expect(backward[0]).toBeGreaterThan(100);
  });

  it('never dies with shortcuts', () => {
    for (const spread of [0.01, 0.05, 0.1, 0.3]) for (const norm of [false, true]) expect(sizesOf({ layers: 30, spread, bend: 'ReLU', shortcut: true, norm }).backward[0]).toBeGreaterThan(0.9);
  });
});
