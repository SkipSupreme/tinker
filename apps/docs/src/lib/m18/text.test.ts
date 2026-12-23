import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cpuForward, M18_CONFIG, vocabHash } from './engine';
import { onCpu, openFile } from './model';
import { COUNTING, decode, encode, VOCAB } from './text';

const shelf = new URL('../../../public/m18/', import.meta.url);
const text = readFileSync(new URL('tinyshakespeare.txt', shelf), 'utf8');
const file = readFileSync(new URL('reference.bin', shelf));
const reference = await openFile(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);

describe('the alphabet', () => {
  it('is every character in the text, in order', () => {
    expect([...new Set(text)].sort().join('')).toBe(VOCAB);
    expect(VOCAB).toHaveLength(M18_CONFIG.vocabSize);
  });

  it('goes to numbers and back, without what the model never saw', () => {
    expect(decode(encode('To be, or not?\n'))).toBe('To be, or not?\n');
    expect(decode(encode('2B é or'))).toBe('B  or');
  });

  it('is the one the reference model learned, and no other will do', async () => {
    expect(reference.meta.vocabHash).toBe(await vocabHash(VOCAB));
    const other = new Uint8Array(file);
    other.set(new TextEncoder().encode((await vocabHash('abc')).slice(0, 8)), file.indexOf(reference.meta.vocabHash));
    await expect(openFile(other.buffer)).rejects.toThrow('alphabet');
  });
});

describe('what counting scores', () => {
  const ids = encode(text);
  const cut = Math.floor(0.9 * ids.length);
  const V = VOCAB.length;
  /** Loss on the last tenth of a table that looks `back` characters back. */
  function counting(back: 0 | 1): number {
    const table = new Float64Array(V ** (back + 1)).fill(1);
    const row = (i: number) => (back ? ids[i - 1] * V : 0);
    for (let i = back; i < cut; i++) table[row(i) + ids[i]]++;
    const totals = Float64Array.from({ length: V ** back }, (_, r) => table.subarray(r * V, r * V + V).reduce((a, b) => a + b, 0));
    let loss = 0;
    for (let i = cut + back; i < ids.length; i++) loss -= Math.log(table[row(i) + ids[i]] / totals[row(i) / V]);
    return loss / (ids.length - cut - back);
  }

  it('matches the numbers on the chart', () => {
    expect(counting(0)).toBeCloseTo(COUNTING[0], 2);
    expect(counting(1)).toBeCloseTo(COUNTING[1], 2);
  });
});

describe('the reference model in plain JavaScript', () => {
  const { contextLen: T, vocabSize: V } = M18_CONFIG;
  const ids = Int32Array.from(encode(text.slice(-2000)));

  it('scores real text as well as its file says', () => {
    const windows = 6;
    const scores = cpuForward(reference.weights, ids.subarray(0, windows * T), M18_CONFIG, windows);
    let loss = 0;
    for (let i = 0; i < windows * T; i++) {
      const row = scores.subarray(i * V, i * V + V);
      const top = Math.max(...row);
      loss -= row[ids[i + 1]] - top - Math.log(row.reduce((sum, s) => sum + Math.exp(s - top), 0));
    }
    expect(Math.abs(loss / (windows * T) - reference.meta.valLoss)).toBeLessThan(0.3);
  });

  it('gives a short text the same scores as a padded one', async () => {
    const seen = [...ids.subarray(0, 10)];
    const padded = new Int32Array(T);
    padded.set(seen);
    const whole = cpuForward(reference.weights, padded, M18_CONFIG, 1).subarray(9 * V, 10 * V);
    const alone = await onCpu(reference.weights)(seen);
    for (let i = 0; i < V; i++) expect(alone[i]).toBeCloseTo(whole[i], 4);
  });
});
