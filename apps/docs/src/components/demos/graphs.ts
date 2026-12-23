/**
 * The graphs of module 12. A box holds a number. It's an input, or one operation
 * made it out of boxes that were there before. GraphForgeBackprop,
 * TopoSortWalkthrough and ValueClassBuilder share this, so the walk by hand and
 * the learner's own Python are about the same graphs.
 */
import type { Vec2 } from 'svelte-mafs';
import { plain } from './algebra';

export interface Operation {
  /** Written on the box it makes. */
  sign: string;
  run: (...inputs: number[]) => number;
  /** One for each input, from what came out and what went in. */
  slopes: (out: number, ...inputs: number[]) => number[];
}

const ADD: Operation = { sign: '+', run: (a, b) => a + b, slopes: () => [1, 1] };
const TIMES: Operation = { sign: '×', run: (a, b) => a * b, slopes: (_, a, b) => [b, a] };
const TANH: Operation = { sign: 'tanh', run: Math.tanh, slopes: (out) => [1 - out * out] };
const plus = (n: number): Operation => ({ sign: `+ ${n}`, run: (a) => a + n, slopes: () => [1] });
const by = (n: number): Operation => ({ sign: `× ${n}`, run: (a) => a * n, slopes: () => [n] });

export interface Box {
  name: string;
  /** An input has none. */
  op?: Operation;
  /** What it was made from. */
  from: string[];
  /** Where it is, in percent of the picture. */
  at: Vec2;
}

/** A number for each box, by name. */
export type Numbers = Record<string, number>;

export interface Graph {
  math: string;
  /** Every box comes after the ones it was made from, so the last one is the answer. */
  boxes: Box[];
  inputs: Numbers;
}

const input = (name: string, ...at: Vec2): Box => ({ name, from: [], at });
const made = (name: string, op: Operation, from: string[], ...at: Vec2): Box => ({ name, op, from, at });

export const PRODUCT: Graph = {
  math: '(a + b) \\times c',
  boxes: [input('a', 10, 17), input('b', 10, 50), input('c', 10, 83), made('e', ADD, ['a', 'b'], 48, 33), made('f', TIMES, ['e', 'c'], 88, 58)],
  inputs: { a: 2, b: -3, c: 10 },
};

export const SQUARE: Graph = {
  math: 'a \\times a',
  boxes: [input('a', 16, 50), made('f', TIMES, ['a', 'a'], 84, 50)],
  inputs: { a: 3 },
};

export const SQUARE_PLUS: Graph = {
  math: 'a \\times a + b',
  boxes: [input('a', 10, 30), input('b', 10, 80), made('e', TIMES, ['a', 'a'], 50, 30), made('f', ADD, ['e', 'b'], 88, 55)],
  inputs: { a: 3, b: 4 },
};

/** Andrej Karpathy's neuron from the micrograd lecture, without its second input. This b makes the slope of the tanh a half. */
export const NEURON: Graph = {
  math: '\\tanh(w \\times x + b)',
  boxes: [
    input('w', 10, 17),
    input('x', 10, 50),
    input('b', 10, 83),
    made('p', TIMES, ['w', 'x'], 36, 33),
    made('n', ADD, ['p', 'b'], 62, 58),
    made('o', TANH, ['n'], 90, 58),
  ],
  inputs: { w: -3, x: 2, b: 6.8813735870195432 },
};

/** Here the order of the walk back matters: a feeds two boxes, and x hears about both through a. */
export const DIAMOND: Graph = {
  math: 'd = (3x + 1) \\times 6x',
  boxes: [
    input('x', 10, 50),
    made('a', by(3), ['x'], 35, 50),
    made('b', plus(1), ['a'], 62, 21),
    made('c', by(2), ['a'], 62, 79),
    made('d', TIMES, ['b', 'c'], 90, 50),
  ],
  inputs: { x: 1 },
};

/** The way forward: every box's number. */
export function forward(boxes: Box[], inputs: Numbers): Numbers {
  const data: Numbers = {};
  for (const { name, op, from } of boxes) data[name] = op ? op.run(...from.map((n) => data[n])) : inputs[name];
  return data;
}

export interface Wire {
  from: string;
  to: string;
  slope: number;
}

export const wiresOf = (boxes: Box[], data: Numbers): Wire[] =>
  boxes.flatMap(({ name, op, from }) => {
    const slopes = op?.slopes(data[name], ...from.map((n) => data[n])) ?? [];
    return slopes.map((slope, i) => ({ from: from[i], to: name, slope }));
  });

/** One box takes its turn: its own slope, times the slope on each wire into it, is added to whatever is at the other end. */
export function sendBack(name: string, wires: Wire[], grad: Numbers): Numbers {
  const after = { ...grad };
  for (const { from, to, slope } of wires) if (to === name) after[from] = (after[from] ?? 0) + grad[name] * slope;
  return after;
}

/** The boxes that were made from this one. */
export const madeFrom = (name: string, boxes: Box[]): string[] => boxes.filter((b) => b.from.includes(name)).map((b) => b.name);

/** "3 × (−2) = −6" */
export const product = (a: number, b: number): string => `${plain(a)} × ${b < 0 ? `(${plain(b)})` : plain(b)} = ${plain(a * b)}`;
