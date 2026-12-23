import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { M18_CONFIG, readCheckpoint } from '../../lib/m18/engine';
import { decode, encode } from '../../lib/m18/text';
import { ADDED, pieces, running, scores } from './stream';
import { softmax } from './surprise';

const { vocabSize } = M18_CONFIG;
const file = readFileSync(new URL('../../../public/m18/reference.bin', import.meta.url));
const { params: weights } = readCheckpoint(new Uint8Array(file).buffer, M18_CONFIG);

/** For every height, from the start up: the chances of the next character after each one in the text. */
const readings = (text: string): number[][][] =>
  running(pieces(weights, encode(text))).map((stream) => {
    const table = scores(weights, stream);
    return Array.from({ length: text.length }, (_, i) => softmax(Array.from(table.subarray(i * vocabSize, (i + 1) * vocabSize))));
  });
const best = (chances: number[]): string => decode([chances.indexOf(Math.max(...chances))]);

describe('what the lesson on the residual stream says', () => {
  it('follows the n from itself to a g', () => {
    const atTheN = readings('that they saw the kin').map((rows) => rows[rows.length - 1]);
    expect(atTheN).toHaveLength(ADDED.length + 1);
    // start, attention 1, MLP 1 … MLP 4
    expect(atTheN.map(best).join('')).toBe('nno dd gg');
    const g = atTheN.map((chances) => Math.round(100 * chances[encode('g')[0]]));
    expect(g).toEqual([0, 0, 3, 4, 13, 21, 28, 42, 90]);
  });

  it('has some guesses right after one block, and the most at the top', () => {
    const text = 'that they saw the king';
    const afterBlocks = readings(text).filter((_, additions) => additions % 2 === 0);
    expect(afterBlocks[0].map(best).join('')).toBe(text);
    // The grid shows as many letters as there's room for. On the narrowest phone that's the last 7.
    for (let shown = 7; shown <= text.length; shown += 1) {
      const isRight = (chances: number[], i: number) => i >= text.length - shown && best(chances) === text[i + 1];
      const [start, first, ...above] = afterBlocks.map((rows) => rows.filter(isRight).length);
      expect(start).toBe(0);
      expect(first).toBeGreaterThan(0);
      expect(above.pop()).toBeGreaterThan(Math.max(first, ...above));
    }
    // After "th" it says e from the first block up, and after "the " the finished model says s.
    const afterTh = [...text.matchAll(/th/g)].map(({ index }) => index + 1);
    expect(afterTh).toHaveLength(3);
    for (const rows of afterBlocks.slice(1)) expect(afterTh.map((i) => best(rows[i])).join('')).toBe('eee');
    expect(best(afterBlocks[4][text.indexOf('the ') + 3])).toBe('s');
  });
});
