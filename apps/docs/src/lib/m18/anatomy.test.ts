import { describe, expect, it } from 'vitest';
import { BYTES, jobOf, PLACES, WEIGHTS } from './anatomy';
import { flattenParams, M18_CONFIG, paramElementCount, seededInitWeights } from './engine';
import { VOCAB } from './text';

describe('the map of a saved model', () => {
  it('covers the file exactly', () => {
    expect(WEIGHTS).toBe(paramElementCount(M18_CONFIG));
    expect(BYTES).toBe(824_576);
    expect(PLACES.reduce((n, p) => n + p.weights, 0)).toBe(WEIGHTS);
    expect(() => jobOf(WEIGHTS)).toThrow();
  });

  it('puts every weight where the engine keeps it', () => {
    const params = seededInitWeights(M18_CONFIG, 'map');
    const flat = flattenParams(params, M18_CONFIG);
    /** The number whose job reads like this. */
    const named = (place: string, job: string) => {
      const found = [...flat.keys()].filter((i) => { const it = jobOf(i); return it.place === place && it.job === job; });
      expect(found, `${place}: ${job}`).toHaveLength(1);
      return flat[found[0]];
    };
    const e = VOCAB.indexOf('e');
    expect(named('Token embedding', 'Number 12 of the 64 that stand for "e"')).toBe(params.wte[e * 64 + 11]);
    expect(named('Positions', 'Number 1 of the 64 that say "place 64"')).toBe(params.wpe[63 * 64]);
    // Key 3 of head 2, from input 5: row 4, column 64 + 16 + 2.
    expect(named('Block 3, attention', "Takes input 5 into number 3 of head 2's key")).toBe(params.blocks[2].wQKV[4 * 192 + 82]);
    expect(named('Block 4, attention', "Takes number 16 of head 4's answer into output 1")).toBe(params.blocks[3].wAttnOut[63 * 64]);
    expect(named('Block 1, MLP', 'Takes input 2 into hidden unit 256')).toBe(params.blocks[0].wFFN1[256 + 255]);
    expect(named('Block 1, MLP', 'Takes hidden unit 256 into output 2')).toBe(params.blocks[0].wFFN2[255 * 64 + 1]);
  });
});
