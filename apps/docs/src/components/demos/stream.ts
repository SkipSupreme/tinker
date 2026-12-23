/**
 * The module 16 widgets share this. It runs the trained model the way lib/m18/engine
 * does, and keeps apart what the engine adds together: the row every character starts
 * with, and the row that each attention and each MLP adds to it.
 */
import { M18_CONFIG } from '../../lib/m18/engine/config';
import type { ModelParamData } from '../../lib/m18/engine/core';
import { causalSdpa, embeddingGather, gelu, layerNorm, matmul, residualAdd, unembedding } from '../../lib/m18/engine/cpu/twins';

const { vocabSize, dModel, dFF, nHead, nLayer } = M18_CONFIG;

/** What gets added to the stream, from the bottom up. */
export const ADDED: readonly string[] = Array.from({ length: nLayer }, (_, l) => [`attention ${l + 1}`, `MLP ${l + 1}`]).flat();

/**
 * Nine tables with one row of 64 for every character: the start, then the eight in ADDED.
 * Their sum is what goes into the last LayerNorm. Whatever is in `off` adds zeros instead.
 */
export function pieces(weights: ModelParamData, ids: readonly number[], off?: ReadonlySet<number>): Float32Array[] {
  const n = ids.length;
  let x = embeddingGather(Int32Array.from(ids), n, weights.wte, weights.wpe, vocabSize, dModel);
  const all = [x];
  const add = (piece: () => Float32Array): void => {
    const made = off?.has(all.length - 1) ? new Float32Array(n * dModel) : piece();
    all.push(made);
    x = residualAdd(x, made);
  };
  for (const b of weights.blocks) {
    add(() => {
      const qkv = matmul(layerNorm(x, b.ln1Gamma, b.ln1Beta, n, dModel), b.wQKV, n, dModel, 3 * dModel);
      return matmul(causalSdpa(qkv, 1, n, dModel, nHead), b.wAttnOut, n, dModel, dModel);
    });
    add(() => {
      const wide = gelu(matmul(layerNorm(x, b.ln2Gamma, b.ln2Beta, n, dModel), b.wFFN1, n, dModel, dFF));
      return matmul(wide, b.wFFN2, n, dFF, dModel);
    });
  }
  return all;
}

/** The stream after 0, 1, 2 … 8 additions. */
export function running(all: readonly Float32Array[]): Float32Array[] {
  const sums = [all[0]];
  for (const piece of all.slice(1)) sums.push(residualAdd(sums[sums.length - 1], piece));
  return sums;
}

/** Every character's scores for the 65 that could come next: the last LayerNorm, then the token table. */
export function scores(weights: ModelParamData, stream: Float32Array, normed = true): Float32Array {
  const n = stream.length / dModel;
  const last = normed ? layerNorm(stream, weights.lnFGamma, weights.lnFBeta, n, dModel) : stream;
  return unembedding(last, weights.wte, n, dModel, vocabSize);
}
