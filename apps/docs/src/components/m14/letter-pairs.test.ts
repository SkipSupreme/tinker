import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { boxMuller, seededRng } from '../../lib/m18/engine/rng';
import { encode } from '../../lib/m18/text';
import { softmax } from '../demos/surprise';
import { COUNTS, TIMES, idOf } from './letter-pairs';

const text = encode(readFileSync('public/m18/tinyshakespeare.txt', 'utf8'));
const cut = Math.floor(0.9 * text.length);
const countPairs = (ids: number[]) => {
  const counts = COUNTS.map((row) => row.map(() => 0));
  for (let i = 1; i < ids.length; i++) counts[ids[i - 1]][ids[i]]++;
  return counts;
};
const hidden = countPairs(text.slice(cut));
const pairs = (counts: readonly (readonly number[])[]) => counts.flatMap((row, i) => row.map((n, j) => ({ i, j, n })));

it('is what you get by counting', () => {
  expect(COUNTS).toEqual(countPairs(text.slice(0, cut)));
  expect(TIMES).toEqual(COUNTS.map((row) => row.reduce((a, b) => a + b, 0)));
});

it('has the numbers the lessons quote', () => {
  expect(cut).toBe(1_003_854);
  expect(pairs(COUNTS).filter(({ n }) => n > 0)).toHaveLength(1380);
  expect([TIMES[idOf('q')], COUNTS[idOf('q')][idOf('u')], TIMES[idOf(' ')]]).toEqual([563, 563, 153_275]);
  expect(COUNTS[idOf('t')][idOf('h')] / TIMES[idOf('t')]).toBeCloseTo(0.34, 2);
  expect(COUNTS[idOf('e')][idOf(' ')] / TIMES[idOf('e')]).toBeCloseTo(0.29, 2);
});

it('has a 0 for the S and P of Prospero, and scores 2.48 once every box gets one more', () => {
  expect([COUNTS[idOf('S')][idOf('P')], hidden[idOf('S')][idOf('P')]]).toEqual([0, 63]);
  const total = pairs(hidden).reduce((sum, { n }) => sum + n, 0);
  const loss = -pairs(hidden).reduce((sum, { i, j, n }) => sum + n * Math.log((COUNTS[i][j] + 1) / (TIMES[i] + 65)), 0) / total;
  expect(loss).toBeCloseTo(2.482, 3);
});

it('gives the u after a q a chance of 18% when the network has trained for 100 steps', () => {
  // The start and the steps are the ones in BigramTwoWays. Every row trains on its own, so this only needs one.
  const dice = seededRng('tinker');
  const start = COUNTS.map((row) => row.map(() => 0.02 * boxMuller(dice)[0]));
  const all = TIMES.reduce((a, b) => a + b, 0);
  const q = idOf('q');
  let scores = start[q];
  for (let step = 0; step < 100; step++) {
    const p = softmax(scores);
    scores = scores.map((score, j) => score - (50 * (TIMES[q] * p[j] - COUNTS[q][j])) / all);
  }
  expect(softmax(scores)[idOf('u')]).toBeCloseTo(0.18, 2);
});
