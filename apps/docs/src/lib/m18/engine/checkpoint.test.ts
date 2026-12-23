// The byte layout of a saved model is a promise: files people downloaded have
// to keep opening.

import { describe, expect, it } from 'vitest';
import { M18_CONFIG } from './config';
import { seededInitWeights } from './engine';
import {
  paramElementCount,
  flattenParams,
  unflattenParams,
  vocabHash,
  writeCheckpoint,
  readCheckpoint,
  _CHECKPOINT_INTERNALS,
  HEADER_BYTES,
  type CheckpointMeta,
} from './checkpoint';

const { MAGIC } = _CHECKPOINT_INTERNALS;

function makeMeta(overrides: Partial<CheckpointMeta> = {}): CheckpointMeta {
  return {
    format: MAGIC,
    config: M18_CONFIG,
    seed: '1337',
    vocabHash: 'deadbeef'.repeat(8),
    iter: 2000,
    valLoss: 2.197,
    createdAt: '2026-05-25T04:20:00.000Z',
    ...overrides,
  };
}

/** Puts anything at all where the header goes. */
function writeHeader(file: ArrayBuffer, header: unknown): void {
  const text = new TextEncoder().encode(JSON.stringify(header));
  new Uint8Array(file, 0, HEADER_BYTES).fill(0x20).set(text);
}

/** Bit-for-bit, and far faster than toEqual over 200k floats. */
const sameBytes = (a: Float32Array, b: Float32Array) =>
  Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(Buffer.from(b.buffer, b.byteOffset, b.byteLength));

describe('paramElementCount', () => {
  it('counts 206,016 for the capstone model', () => {
    const n = paramElementCount(M18_CONFIG);
    // wte (65·64) + wpe (64·64) + 4·(2·64 + 64·192 + 64·64 + 2·64 + 64·256 + 256·64) + 2·64
    // = 4160 + 4096 + 4·49408 + 128 = 206016
    expect(n).toBe(206016);
  });
});

describe('flatten / unflatten round-trip', () => {
  it('seededInitWeights → flatten → unflatten preserves every value', () => {
    const a = seededInitWeights(M18_CONFIG, 'hamlet');
    const flat = flattenParams(a, M18_CONFIG);
    const b = unflattenParams(flat, M18_CONFIG);

    expect(sameBytes(b.wte, a.wte)).toBe(true);
    expect(sameBytes(b.wpe, a.wpe)).toBe(true);
    expect(sameBytes(b.lnFGamma, a.lnFGamma)).toBe(true);
    expect(sameBytes(b.lnFBeta, a.lnFBeta)).toBe(true);
    expect(b.blocks).toHaveLength(a.blocks.length);
    for (let i = 0; i < a.blocks.length; i++) {
      const x = a.blocks[i], y = b.blocks[i];
      expect(sameBytes(y.ln1Gamma, x.ln1Gamma)).toBe(true);
      expect(sameBytes(y.ln1Beta, x.ln1Beta)).toBe(true);
      expect(sameBytes(y.wQKV, x.wQKV)).toBe(true);
      expect(sameBytes(y.wAttnOut, x.wAttnOut)).toBe(true);
      expect(sameBytes(y.ln2Gamma, x.ln2Gamma)).toBe(true);
      expect(sameBytes(y.ln2Beta, x.ln2Beta)).toBe(true);
      expect(sameBytes(y.wFFN1, x.wFFN1)).toBe(true);
      expect(sameBytes(y.wFFN2, x.wFFN2)).toBe(true);
    }
  });

  it('rejects a flat buffer whose length does not match the config', () => {
    const flat = new Float32Array(paramElementCount(M18_CONFIG) - 1);
    expect(() => unflattenParams(flat, M18_CONFIG)).toThrow(/expected/);
  });
});

describe('writeCheckpoint / readCheckpoint', () => {
  it('round-trips meta + params with bit-equal floats', async () => {
    const params = seededInitWeights(M18_CONFIG, 'hamlet');
    const meta = makeMeta();
    const blob = writeCheckpoint(flattenParams(params, M18_CONFIG), meta);

    // header (512) + 206016 floats * 4 bytes = 824576
    expect(blob.size).toBe(HEADER_BYTES + paramElementCount(M18_CONFIG) * 4);

    const buf = await blob.arrayBuffer();
    const { meta: meta2, params: params2 } = readCheckpoint(buf, M18_CONFIG);

    expect(meta2).toEqual(meta);
    expect(params2.wte).toEqual(params.wte);
    expect(params2.blocks[0].wQKV).toEqual(params.blocks[0].wQKV);
    expect(params2.blocks[3].wFFN2).toEqual(params.blocks[3].wFFN2);
  });

  it('takes a seed in any alphabet', async () => {
    const flat = flattenParams(seededInitWeights(M18_CONFIG, 'x'), M18_CONFIG);
    const seed = 'ハムレット'.repeat(8);
    const file = await writeCheckpoint(flat, makeMeta({ seed })).arrayBuffer();
    expect(file.byteLength).toBe(HEADER_BYTES + flat.byteLength);
    expect(readCheckpoint(file, M18_CONFIG).meta.seed).toBe(seed);
  });

  it('rejects a file that is something else', async () => {
    const flat = flattenParams(seededInitWeights(M18_CONFIG, 'x'), M18_CONFIG);
    const file = await writeCheckpoint(flat, makeMeta({ format: 'tinker-m18-v0' as typeof MAGIC })).arrayBuffer();
    expect(() => readCheckpoint(file, M18_CONFIG)).toThrow(/format/);
    expect(() => readCheckpoint(new ArrayBuffer(900_000), M18_CONFIG)).toThrow(/JSON/);
  });

  it.each([
    ['a seed that is not text', { seed: null }],
    ['steps that are not a count', { iter: -3.5 }],
    ['a loss that is not a number', { valLoss: Number.NaN }],
    ['a loss below zero', { valLoss: -1 }],
    ['a date that is none', { createdAt: 'last Tuesday, I think' }],
    ['a date that is a number', { createdAt: 2026 }],
    ['no sizes at all', { config: null }],
  ])('rejects %s', async (_, wrong) => {
    const flat = flattenParams(seededInitWeights(M18_CONFIG, 'x'), M18_CONFIG);
    const file = await writeCheckpoint(flat, makeMeta()).arrayBuffer();
    writeHeader(file, { ...makeMeta(), ...wrong });
    expect(() => readCheckpoint(file, M18_CONFIG)).toThrow(/^readCheckpoint: .*header/);
  });

  it('rejects a header with nothing in it', async () => {
    const file = await writeCheckpoint(flattenParams(seededInitWeights(M18_CONFIG, 'x'), M18_CONFIG), makeMeta()).arrayBuffer();
    writeHeader(file, null);
    expect(() => readCheckpoint(file, M18_CONFIG)).toThrow(/^readCheckpoint: .*header/);
  });

  it.each([Number.NaN, Infinity])('neither reads nor writes a weight of %f', async (bad) => {
    const flat = flattenParams(seededInitWeights(M18_CONFIG, 'x'), M18_CONFIG);
    const file = await writeCheckpoint(flat, makeMeta()).arrayBuffer();
    new DataView(file).setFloat32(file.byteLength - 4, bad, true);
    expect(() => readCheckpoint(file, M18_CONFIG)).toThrow(/weight/);
    flat[7] = bad;
    expect(() => writeCheckpoint(flat, makeMeta())).toThrow(/weight/);
  });

  it('rejects a config mismatch on read', async () => {
    const blob = writeCheckpoint(flattenParams(seededInitWeights(M18_CONFIG, 'x'), M18_CONFIG), makeMeta());
    const buf = await blob.arrayBuffer();
    const wrongCfg = { ...M18_CONFIG, dModel: 128 };
    expect(() => readCheckpoint(buf, wrongCfg)).toThrow(/dModel/);
  });

  it('rejects a truncated buffer', async () => {
    const blob = writeCheckpoint(flattenParams(seededInitWeights(M18_CONFIG, 'x'), M18_CONFIG), makeMeta());
    const buf = await blob.arrayBuffer();
    const truncated = buf.slice(0, buf.byteLength - 4);
    expect(() => readCheckpoint(truncated, M18_CONFIG)).toThrow(/bytes/);
  });
});

describe('determinism: twin-seed produces byte-identical .bin', () => {
  it('same seed string → byte-identical flattened weights', () => {
    const a = flattenParams(seededInitWeights(M18_CONFIG, 'hamlet'), M18_CONFIG);
    const b = flattenParams(seededInitWeights(M18_CONFIG, 'hamlet'), M18_CONFIG);
    expect(a.byteLength).toBe(b.byteLength);
    // Compare byte-by-byte at the underlying buffer level.
    const aU8 = new Uint8Array(a.buffer);
    const bU8 = new Uint8Array(b.buffer);
    for (let i = 0; i < aU8.length; i++) {
      if (aU8[i] !== bU8[i]) throw new Error(`twin diverges at byte ${i}`);
    }
  });

  it('seed differing by one character → diverges almost everywhere', () => {
    const a = flattenParams(seededInitWeights(M18_CONFIG, 'hamlet'), M18_CONFIG);
    const b = flattenParams(seededInitWeights(M18_CONFIG, 'Hamlet'), M18_CONFIG);
    // Not byte-identical: expect divergence in the vast majority of bytes.
    let diff = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
    expect(diff / a.length).toBeGreaterThan(0.99);
  });

  it('same seed → byte-identical .bin checkpoint', async () => {
    const meta = makeMeta();
    const file = () => writeCheckpoint(flattenParams(seededInitWeights(M18_CONFIG, 'hamlet'), M18_CONFIG), meta).arrayBuffer();
    const [a, b] = [await file(), await file()];
    expect(a.byteLength).toBe(b.byteLength);
    const aU8 = new Uint8Array(a), bU8 = new Uint8Array(b);
    for (let i = 0; i < aU8.length; i++) {
      if (aU8[i] !== bU8[i]) throw new Error(`bin diverges at byte ${i}`);
    }
  });
});

describe('vocabHash', () => {
  it('produces a stable 64-char hex digest', async () => {
    const h = await vocabHash('\n !$&\',-.3:;?ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz');
    expect(h).toMatch(/^[0-9a-f]{64}$/);
  });

  it('different vocabs → different hashes', async () => {
    const a = await vocabHash('abc');
    const b = await vocabHash('abd');
    expect(a).not.toBe(b);
  });
});
