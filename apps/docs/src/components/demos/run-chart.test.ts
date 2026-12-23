import { expect, it } from 'vitest';
import { drawn, ending, everyStep, heldOut, highest, lowest } from './run-chart';

const run = { steps: 500, loss: Array.from({ length: 251 }, (_, k) => 400 - k), heldOut: Array.from({ length: 21 }, (_, k) => 300 + (k - 5) ** 2) };
const broken = { steps: 500, loss: run.loss.map((v, k) => (k < 100 ? v : null)), heldOut: run.heldOut.map((v, k) => (k < 8 ? v : null)) };

it('keeps every recorded loss and fills in between', () => {
  const all = everyStep(run);
  expect(all).toHaveLength(500);
  expect(all[0]).toBe(4);
  expect(all[200]).toBeCloseTo(3, 9);
  expect(all[201]).toBeCloseTo(2.995, 9);
  expect(all[499]).toBeCloseTo(1.5, 9);
});

it('knows where the dots go, and which one is lowest', () => {
  expect(heldOut(run)[20]).toEqual({ step: 500, loss: 5.25 });
  expect(heldOut(run)[lowest(run)]).toEqual({ step: 125, loss: 3 });
  expect(ending(run)).toBe(5.25);
  expect(highest(run)).toBe(5.25);
});

it('stops where a run broke off', () => {
  const all = everyStep(broken);
  expect(all[198]).toBeCloseTo(3.01, 9);
  expect(all.slice(198 + 1).every(Number.isNaN)).toBe(true);
  expect(heldOut(broken)).toHaveLength(8);
  expect(ending(broken)).toBeNull();
  expect(highest(broken)).toBe(4);
});

it('draws a line up to the edge of the chart and no further', () => {
  expect(drawn(run, 5)).toEqual(everyStep(run));
  // It leaves a chart that goes up to 3 after step 200, and the average needs 5 more steps above the edge.
  const climbing = { steps: 500, loss: Array.from({ length: 251 }, (_, k) => (k <= 100 ? 200 + k : 100_000)), heldOut: run.heldOut };
  const line = drawn(climbing, 3);
  expect(line[200]).toBeCloseTo(3, 9);
  expect(line.slice(201, 207)).toEqual(Array(6).fill(6));
  expect(line.slice(207).every(Number.isNaN)).toBe(true);
});
