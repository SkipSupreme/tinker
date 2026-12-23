import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { encode } from '../../lib/m18/text';
import { softmax } from '../demos/surprise';
import { MAP, VECTORS } from './letter-vectors';
import { ranked } from './letters';
import { KEPT, SIZE, guess, read, readAll } from './rnn';
import { RNN } from './rnn-net';
import { layer, unpack, type Packed } from './weights';
import { WINDOW } from './window-net';

const text = encode(readFileSync('public/m18/tinyshakespeare.txt', 'utf8'));
/** Places all over the tenth that neither network was trained on. */
const cut = Math.floor(0.9 * text.length);
const places = (howMany: number): number[] => Array.from({ length: howMany }, (_, i) => cut + 64 + Math.floor((i * (text.length - cut - 128)) / howMany));
const numbers = (parts: Record<string, Packed>) => Object.values(parts).reduce((sum, part) => sum + unpack(part).flat().length, 0);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

const [C, W1, [b1], W2, [b2]] = [WINDOW.C, WINDOW.W1, WINDOW.b1, WINDOW.W2, WINDOW.b2].map(unpack);
/** What the three-letter network says after three letters. */
const next = (ids: number[]) => softmax(layer(layer(ids.flatMap((id) => C[id]), W1, b1).map(Math.tanh), W2, b2));
const favorite = (ids: number[]) => ranked(next(ids))[0];

it('has a recurrent network of 12,480 numbers that scores about 2.03 on new text', () => {
  expect(numbers(RNN)).toBe(12_480);
  const losses = places(60).flatMap((at) => {
    const memories = readAll(text.slice(at, at + 64));
    return memories.map((h, t) => -Math.log(guess(h)[text[at + t + 1]]));
  });
  expect(mean(losses)).toBeGreaterThan(1.9);
  expect(mean(losses)).toBeLessThan(2.15);
});

it('forgets a third at every letter', () => {
  const nudge = 1e-4;
  const later = [1, 2, 5, 10];
  const kept = places(40).map((at, k) => {
    const ids = text.slice(at, at + 32);
    const h = readAll(ids.slice(0, 20)).at(-1)!;
    // Nudges along a few of the 64 numbers stand in for all directions.
    const sizes = [0, 1, 2, 3].map((n) => {
      let [plain, pushed] = [h, h.map((x, j) => x + (j === (17 * k + 16 * n) % SIZE ? nudge : 0))];
      return ids.slice(20).map((id) => {
        [plain, pushed] = [read(plain, id), read(pushed, id)];
        return (Math.hypot(...plain.map((x, j) => x - pushed[j])) / nudge) ** 2;
      });
    });
    return later.map((n) => Math.sqrt(mean(sizes.map((squares) => squares[n - 1]))));
  });
  later.forEach((n, i) => {
    const average = mean(kept.map((row) => row[i]));
    expect(average / KEPT[n], `${n} letters later`).toBeGreaterThan(0.75);
    expect(average / KEPT[n], `${n} letters later`).toBeLessThan(1.3);
  });
});

it('has a three-letter network of 19,915 numbers that scores about 1.83', () => {
  expect(numbers(WINDOW)).toBe(19_915);
  const losses = places(1500).map((at) => -Math.log(next(text.slice(at - 3, at))[text[at]]));
  expect(mean(losses)).toBeGreaterThan(1.7);
  expect(mean(losses)).toBeLessThan(1.98);
});

it('has a fair idea of what follows three letters it has never seen', () => {
  expect(next(encode('bik'))[encode('e')[0]]).toBeGreaterThan(0.9);
  expect(ranked(next(encode('zeb'))).slice(0, 4).sort()).toEqual(encode('eluy'));

  const before = (at: number) => 65 * (65 * text[at - 3] + text[at - 2]) + text[at - 1];
  const seen = new Set<number>();
  for (let at = 3; at < cut; at++) seen.add(before(at));
  const unseen = text.flatMap((_, at) => (at >= cut + 3 && !seen.has(before(at)) ? [at] : []));
  expect((text.length - cut) / unseen.length).toBeCloseTo(72, 0);
  const right = unseen.filter((at) => favorite(text.slice(at - 3, at)) === text[at]);
  expect(right.length / unseen.length).toBeCloseTo(0.32, 2);
});

it('takes the letter map from the recorded model', () => {
  const file = readFileSync('public/m18/reference.bin');
  const weights = new Float32Array(file.buffer.slice(file.byteOffset + 512, file.byteOffset + 512 + 4 * 65 * 64));
  const [a] = encode('a');
  const real = MAP.map((_, i) => Array.from(weights.slice((a + i) * 64, (a + i + 1) * 64)));
  unpack(VECTORS).forEach((row, i) => row.forEach((x, j) => expect(Math.abs(x - real[i][j])).toBeLessThan(0.002)));

  // The two directions they differ in most: multiplying by the spread again and again finds them.
  const middle = real[0].map((_, j) => mean(real.map((row) => row[j])));
  const off = real.map((row) => row.map((x, j) => x - middle[j]));
  const spread = middle.map((_, i) => middle.map((_, j) => off.reduce((sum, row) => sum + row[i] * row[j], 0)));
  const along = (v: number[]) => off.map((row) => row.reduce((sum, x, j) => sum + x * v[j], 0));
  const found: number[][] = [];
  for (const start of [0, 1]) {
    let v = middle.map((_, j) => Math.sin(1 + j + 7 * start));
    for (let round = 0; round < 400; round++) {
      for (const u of found) {
        const shadow = u.reduce((sum, x, j) => sum + x * v[j], 0);
        v = v.map((x, j) => x - shadow * u[j]);
      }
      v = layer(v, spread);
      const size = Math.hypot(...v);
      v = v.map((x) => x / size);
    }
    found.push(v);
  }
  const total = off.flat().reduce((sum, x) => sum + x * x, 0);
  const held = found.map((v) => along(v).reduce((sum, x) => sum + x * x, 0) / total);
  expect(held[0] + held[1]).toBeCloseTo(0.26, 2);
  found.forEach((v, axis) => {
    const at = along(v);
    // Which way a direction points is a coin toss.
    const sign = Math.sign(at[0] * MAP[0][axis]);
    at.forEach((x, i) => expect(sign * x).toBeCloseTo(MAP[i][axis], 2));
  });
});

it('has less than 3% of a swap left ten letters later, wherever the swap was', () => {
  // The lines and the letters that get swapped in are the ones in GradientDecay.
  const line = 'Canst thou remember\nA time before we came unto this cell?';
  const ids = encode(`${line}\nI do not `);
  const plain = readAll(ids);
  for (let i = 0; i < line.length; i++) {
    const [other] = encode('etaoinshr'.replace(line[i], '')[i % 8]);
    const changed = readAll(ids.map((id, t) => (t === i ? other : id)));
    const apart = (t: number) => Math.hypot(...plain[t].map((x, j) => x - changed[t][j]));
    expect(apart(i + 10) / apart(i), `swap at ${i}`).toBeLessThan(0.03);
  }
});
