import { describe, expect, it } from 'vitest';
import { seededRng } from './engine';
import { pick, rank, write } from './sampler';
import { encode } from './text';

const open = { temperature: 1, topK: 65, topP: 1 };

describe('rank', () => {
  it('is a softmax, likeliest first', () => {
    const { ids, p, kept, mass } = rank([1, 3, 2], open);
    expect(ids).toEqual([1, 2, 0]);
    expect(p.map((x) => x.toFixed(4))).toEqual(['0.6652', '0.2447', '0.0900']);
    expect(kept).toBe(3);
    expect(mass).toBeCloseTo(1, 10);
  });

  it('divides by the temperature before the softmax', () => {
    // The lesson's question: scores 5 and 3 at temperature 0.5.
    expect(rank([5, 3], { ...open, temperature: 0.5 }).p[0]).toBeCloseTo(0.982, 3);
  });

  it('survives scores and temperatures at the edge', () => {
    const { p } = rank([900, -900, 0], { ...open, temperature: 0.05 });
    expect(p).toEqual([1, 0, 0]);
  });

  it('keeps K characters, then as many of those as P needs', () => {
    const scores = [0.5, 0.25, 0.15, 0.1].map(Math.log);
    expect(rank(scores, { ...open, topK: 2 }).kept).toBe(2);
    expect(rank(scores, { ...open, topP: 0.75 }).kept).toBe(2);
    expect(rank(scores, { ...open, topP: 0.76 }).kept).toBe(3);
    // Half of what top-k left, 0.375 of 0.75, fits in the first one.
    expect(rank(scores, { temperature: 1, topK: 2, topP: 0.5 }).kept).toBe(1);
  });

  it('never keeps nothing', () => {
    expect(rank([1, 1], { ...open, topP: 0 }).kept).toBe(1);
  });

  it('keeps all 65 at the top of the slider, however unlikely the last ones are', () => {
    const scores = Array.from({ length: 65 }, (_, i) => -i);
    expect(rank(scores, { ...open, temperature: 0.3 }).kept).toBe(65);
  });

  it('takes the likeliest one at temperature zero', () => {
    const ranked = rank([1, 3, 2], { ...open, temperature: 0 });
    expect(ranked.p).toEqual([1, 0, 0]);
    expect(ranked.ids[pick(ranked, 0.999)]).toBe(1);
  });
});

describe('pick', () => {
  it('lands in proportion to the probabilities that were kept', () => {
    const ranked = rank([0.5, 0.25, 0.25].map(Math.log), { ...open, topK: 2 });
    const dice = seededRng('go');
    const counts = [0, 0, 0];
    for (let i = 0; i < 30_000; i++) counts[pick(ranked, dice())]++;
    expect(counts[0] / 30_000).toBeCloseTo(2 / 3, 1);
    expect(counts[2]).toBe(0);
  });

  it('stays inside for the highest and lowest throw', () => {
    const ranked = rank([1, 2, 3], open);
    expect(pick(ranked, 0)).toBe(0);
    expect(pick(ranked, 1 - 2 ** -32)).toBe(2);
  });
});

describe('write', () => {
  it('starts from a line break when it is given nothing to go on', async () => {
    const seen: number[][] = [];
    const next = async (ids: number[]) => (seen.push([...ids]), new Float32Array(65));
    for await (const _ of write(next, [], 1, open, seededRng('go')));
    expect(seen).toEqual([encode('\n')]);
  });

  it('remembers no more than the model can see, however long it writes', async () => {
    let longest = 0;
    const next = async (ids: number[]) => ((longest = Math.max(longest, ids.length)), new Float32Array(65));
    for await (const _ of write(next, encode('ROMEO:'), 300, open, seededRng('go')));
    expect(longest).toBe(64);
  });

  it('feeds every letter back in, and repeats itself with the same dice', async () => {
    // A model that always wants the character after the last one.
    const next = async (ids: number[]) => Float32Array.from({ length: 65 }, (_, id) => (id === ids.at(-1)! + 1 ? 9 : 0));
    const run = async () => {
      const out: number[] = [];
      for await (const { id } of write(next, [10], 4, { ...open, topK: 1 }, seededRng('go'))) out.push(id);
      return out;
    };
    expect(await run()).toEqual([11, 12, 13, 14]);
    expect(await run()).toEqual(await run());
  });
});
