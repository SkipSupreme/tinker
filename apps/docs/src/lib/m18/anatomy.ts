// What every number in a saved model is for.
import { M18_CONFIG } from './engine';
import { nameOf } from './text';

const { vocabSize: V, contextLen: T, dModel: d, nHead, nLayer, dFF } = M18_CONFIG;
const perHead = d / nHead;

/** A run of weights that belong together, in the order the file keeps them. */
interface Part {
  /** Where it sits: one of the stretches a reader can see on a map of the file. */
  place: string;
  rows: number;
  cols: number;
  /** What the number in this row and column does. Both count from 1. */
  job: (row: number, col: number) => string;
}

const norm = (place: string, which: string): Part[] => [
  { place, rows: 1, cols: d, job: (_, c) => `Scales number ${c} ${which}` },
  { place, rows: 1, cols: d, job: (_, c) => `Shifts number ${c} ${which}` },
];

const block = (n: number): Part[] => {
  const attention = `Block ${n}, attention`;
  const mlp = `Block ${n}, MLP`;
  return [
    ...norm(attention, 'after the norm in front of attention'),
    {
      place: attention,
      rows: d,
      cols: 3 * d,
      job: (r, c) => {
        const i = (c - 1) % d;
        return `Takes input ${r} into number ${(i % perHead) + 1} of head ${Math.floor(i / perHead) + 1}'s ${['query', 'key', 'value'][Math.floor((c - 1) / d)]}`;
      },
    },
    { place: attention, rows: d, cols: d, job: (r, c) => `Takes number ${((r - 1) % perHead) + 1} of head ${Math.floor((r - 1) / perHead) + 1}'s answer into output ${c}` },
    ...norm(mlp, 'after the norm in front of the MLP'),
    { place: mlp, rows: d, cols: dFF, job: (r, c) => `Takes input ${r} into hidden unit ${c}` },
    { place: mlp, rows: dFF, cols: d, job: (r, c) => `Takes hidden unit ${r} into output ${c}` },
  ];
};

const PARTS: Part[] = [
  { place: 'Token embedding', rows: V, cols: d, job: (r, c) => `Number ${c} of the 64 that stand for ${nameOf(r - 1)}` },
  { place: 'Positions', rows: T, cols: d, job: (r, c) => `Number ${c} of the 64 that say "place ${r}"` },
  ...Array.from({ length: nLayer }, (_, n) => block(n + 1)).flat(),
  ...norm('Last norm', 'just before the output'),
];

/** Bytes in front of the weights. */
export const HEADER = 512;
export const WEIGHTS = PARTS.reduce((n, p) => n + p.rows * p.cols, 0);
export const BYTES = HEADER + 4 * WEIGHTS;

/** The stretches of the file, for drawing it. */
export const PLACES = PARTS.reduce<{ place: string; weights: number }[]>((all, p) => {
  const last = all.at(-1);
  if (last?.place === p.place) last.weights += p.rows * p.cols;
  else all.push({ place: p.place, weights: p.rows * p.cols });
  return all;
}, []);

export function jobOf(weight: number): { place: string; job: string } {
  let at = weight;
  for (const { place, rows, cols, job } of PARTS) {
    if (at < rows * cols) return { place, job: job(Math.floor(at / cols) + 1, (at % cols) + 1) };
    at -= rows * cols;
  }
  throw new RangeError(`no weight ${weight}`);
}
