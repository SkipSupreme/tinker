import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cpuForward, getBatch, M18_CONFIG, readCheckpoint, seededRng } from '../../lib/m18/engine';
import recorded from '../../lib/m18/reference-run.json';
import { encode } from '../../lib/m18/text';
import { LAST_NORM, LOSS } from './ablation';
import { ADDED, pieces, running, scores } from './stream';

const { contextLen, vocabSize } = M18_CONFIG;
const file = readFileSync(new URL('../../../public/m18/reference.bin', import.meta.url));
const { params: weights } = readCheckpoint(new Uint8Array(file).buffer, M18_CONFIG);

it('adds up to what the engine makes of the same text', () => {
  const ids = encode('ROMEO:\nBut, soft!');
  const engine = cpuForward(weights, Int32Array.from(ids), { ...M18_CONFIG, contextLen: ids.length }, 1);
  const ours = scores(weights, running(pieces(weights, ids))[8]);
  ours.forEach((score, i) => expect(score).toBeCloseTo(engine[i], 4));
});

describe('the losses with pieces switched off', () => {
  // The first few of the pieces of text that every recorded loss is measured on.
  const plays = encode(readFileSync(new URL('../../../public/m18/tinyshakespeare.txt', import.meta.url), 'utf8'));
  const heldOut = Int32Array.from(plays.slice(Math.floor(0.9 * plays.length)));
  const { x, y } = getBatch(heldOut, 6, contextLen, seededRng('held out'));

  function lossWithout(off: number): number {
    const pick = new Set(ADDED.keys().filter((i) => off & (1 << i)));
    let total = 0;
    for (let at = 0; at < x.length; at += contextLen) {
      const stream = running(pieces(weights, Array.from(x.subarray(at, at + contextLen)), pick))[8];
      const table = scores(weights, stream, !(off & (1 << LAST_NORM)));
      for (let i = 0; i < contextLen; i++) {
        const row = Array.from(table.subarray(i * vocabSize, (i + 1) * vocabSize));
        const top = Math.max(...row);
        total += top + Math.log(row.reduce((sum, z) => sum + Math.exp(z - top), 0)) - row[y[at + i]];
      }
    }
    return total / x.length;
  }

  it('starts from the loss that the course recorded', () => {
    expect(LOSS).toHaveLength(512);
    expect(LOSS[0] / 1000).toBeCloseTo(recorded.stops.at(-1)!.loss, 2);
  });

  it('gives lesson 4 its numbers', () => {
    const lesson = readFileSync(new URL('../../content/lessons/stacking-n-and-the-full-forward-pass.mdx', import.meta.url), 'utf8');
    const without = (...pieces: number[]): number => LOSS[pieces.reduce((bits, i) => bits + (1 << i), 0)] / 1000;
    const alone = [...ADDED.keys(), LAST_NORM].map((i) => without(i)).sort((a, b) => b - a);
    expect(alone.slice(0, 2)).toEqual([without(1), without(0)]);
    expect(lesson).toContain(`from ${without().toFixed(2)} to ${alone[0].toFixed(2)}`);
    expect(lesson).toContain(`The first attention comes next, at ${alone[1].toFixed(2)}`);
    expect(lesson).toContain(`somewhere between ${alone.at(-1)!.toFixed(2)} and ${alone[2].toFixed(2)}`);
    expect(lesson).toContain(`blocks 2, 3 and 4 and you're at ${without(2, 3, 4, 5, 6, 7).toFixed(2)}`);
  });

  // 384 characters are a small sample, so close is all they can be.
  it.each([0, 1 << 1, 1 << LAST_NORM, 0b11111111])('finds about the same without %i', (off) => {
    expect(Math.abs(lossWithout(off) - LOSS[off] / 1000)).toBeLessThan(0.05 * LOSS[off] / 1000 + 0.1);
  });
});
