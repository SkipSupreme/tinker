import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cpuForward, M18_CONFIG, readCheckpoint } from '../../lib/m18/engine';
import { causalSdpa, layerNorm, unembedding } from '../../lib/m18/engine/cpu/twins';
import { fillNormal, seededRng } from '../../lib/m18/engine/rng';
import { encode } from '../../lib/m18/text';
import { blend, numbersOf, run, scoresOf, sharesOf } from './attention';

const { contextLen, dModel, nHead, vocabSize } = M18_CONFIG;
const file = readFileSync(new URL('../../../public/m18/reference.bin', import.meta.url));
const { params: weights, meta } = readCheckpoint(new Uint8Array(file).buffer, M18_CONFIG);

const rounded = (n: number, digits = 3): number => Number(n.toFixed(digits));
const dot = (a: readonly number[], b: readonly number[]): number => a.reduce((sum, x, i) => sum + x * b[i], 0);

describe('looking inside the model', () => {
  const ids = encode('ROMEO:\nBut, soft!');

  it('runs it the way the engine does', () => {
    const { out } = run(weights, ids);
    const logits = unembedding(layerNorm(out, weights.lnFGamma, weights.lnFBeta, ids.length, dModel), weights.wte, ids.length, dModel, vocabSize);
    expect(logits).toEqual(cpuForward(weights, Int32Array.from(ids), { ...M18_CONFIG, contextLen: ids.length }, 1));
  });

  it('blends the values into what the engine blends', () => {
    const made = run(weights, ids).made[1];
    const [head, row] = [2, 11];
    const values = ids.map((_, place) => numbersOf(made, 'value', head, place));
    const answer = blend(sharesOf(scoresOf(made, head, row), row), values);
    const engine = causalSdpa(made, 1, ids.length, dModel, nHead).subarray(row * dModel + head * 16, row * dModel + head * 16 + 16);
    answer.forEach((x, i) => expect(x).toBeCloseTo(engine[i], 5));
  });
});

it('hides what comes later, and what is left still adds up to 1', () => {
  expect(sharesOf([1, 1, 5, 9], 1)).toEqual([0.5, 0.5, 0, 0]);
  expect(sharesOf([1, 1, 5, 9]).reduce((a, b) => a + b)).toBeCloseTo(1, 12);
});

describe('what the lessons say about the trained model', () => {
  const TEXT = 'ROMEO:\nBut, soft! what light through yonder window breaks?\nIt is';
  const { made } = run(weights, encode(TEXT));
  /** Which character `row` gives the most to, and how much. */
  const favorite = (block: number, head: number, row: number) => {
    const shares = sharesOf(scoresOf(made[block - 1], head - 1, row), row);
    const share = Math.max(...shares);
    return { place: shares.indexOf(share), share };
  };
  const rows = Array.from({ length: 57 }, (_, i) => i + 7);

  it('has a head that looks for the last line break', () => {
    expect(TEXT).toHaveLength(64);
    expect(favorite(4, 2, 63)).toEqual({ place: TEXT.lastIndexOf('\n'), share: expect.closeTo(0.98, 2) });
    expect(rows.filter((row) => favorite(4, 2, row).place === TEXT.lastIndexOf('\n', row))).toHaveLength(42);
  });

  it.each([[2, 3], [3, 4]])('has a head in block %i that usually looks for the last space, head %i', (block, head) => {
    const some = Array.from(TEXT, (_, row) => row).filter((row) => TEXT.lastIndexOf(' ', row) >= 0);
    expect(some.filter((row) => favorite(block, head, row).place === TEXT.lastIndexOf(' ', row)).length).toBeGreaterThan(some.length * 0.65);
  });

  it('makes the b in "to be or" look past the mask when there is none', () => {
    const scores = scoresOf(run(weights, encode('to be or')).made[1], 2, 3);
    expect(sharesOf(scores)[5]).toBeCloseTo(0.62, 2);
    expect(sharesOf(scores, 3)[2]).toBeCloseTo(0.8, 2);
  });
});

/** The numbers the small widgets show. After training another reference.bin, write them again with `vitest run attention -u`. */
function fromTheModel() {
  // Block 2, head 3.
  const reading = run(weights, encode('to be or')).made[1];
  const scores = Array.from({ length: 8 }, (_, row) => scoresOf(reading, 2, row).map((s) => rounded(s)));

  // Block 1, head 1, and the space after a word of four letters. In the first
  // block, what a character asks and offers depends on itself and its place only.
  const withoutPlaces = { ...weights, wpe: new Float32Array(weights.wpe.length) };
  const spaceAfter = (word: string, model = weights) => {
    const made = run(model, encode(`${word} `)).made[0];
    return scoresOf(made, 0, 4).map((score, place) => ({ score: rounded(score), value: numbersOf(made, 'value', 0, place).map((v) => rounded(v)) }));
  };
  const placed = ['s', 't', 'o', 'p'].map((letter) => spaceAfter(letter.repeat(4)).slice(0, 4));

  const alike = (table: Float32Array): number[][] => {
    const rows = Array.from({ length: contextLen }, (_, p) => Array.from(table.subarray(p * dModel, (p + 1) * dModel)));
    return rows.map((a, p) => rows.slice(0, p).map((b) => Math.round((100 * dot(a, b)) / Math.sqrt(dot(a, a) * dot(b, b)))));
  };
  // The engine draws the token embedding first and the positions right after it.
  const [firstTokens, firstPlaces] = [new Float32Array(vocabSize * dModel), new Float32Array(contextLen * dModel)];
  const rng = seededRng(meta.seed);
  fillNormal(firstTokens, 0.02, rng);
  fillNormal(firstPlaces, 0.02, rng);

  return {
    scores,
    stop: { bare: spaceAfter('stop', withoutPlaces), placed, space: spaceAfter('stop')[4] },
    alike: { before: alike(firstPlaces), after: alike(weights.wpe) },
  };
}

/** JSON with every list of numbers on one line. */
const print = (data: unknown): string =>
  `${JSON.stringify(data, null, 1).replace(/\[[^[\]{}]*\]/g, (list) => list.replace(/\s+/g, ' ').replace('[ ', '[').replace(' ]', ']'))}\n`;

it('gives the numbers the small widgets show', async () => {
  await expect(print(fromTheModel())).toMatchFileSnapshot('./attention-real.json');
});
