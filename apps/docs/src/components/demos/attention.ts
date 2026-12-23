/**
 * The module 15 widgets share this. It runs the trained model the way
 * lib/m18/engine does and keeps what the engine throws away: who looked at
 * whom, and how much.
 *
 * attention-real.json holds the few numbers that a small widget needs, so it
 * doesn't have to download the model. attention.test.ts takes them out of the
 * model again and compares.
 */
import { readCheckpoint } from '../../lib/m18/engine/checkpoint';
import { M18_CONFIG } from '../../lib/m18/engine/config';
import type { ModelParamData } from '../../lib/m18/engine/core';
import { causalSdpa, embeddingGather, gelu, layerNorm, matmul, residualAdd } from '../../lib/m18/engine/cpu/twins';
import { softmax } from './surprise';

const { vocabSize, dModel, dFF, nHead } = M18_CONFIG;

/** How many numbers one head has in a query, a key or a value. */
const WIDTH = dModel / nHead;

/** The score the engine gives a character that comes later. e to the power of this is 0. */
const HIDDEN = -1e30;

/** One row of scores as shares. Characters after `row` are hidden from it. */
export const sharesOf = (scores: readonly number[], row = scores.length - 1): number[] =>
  softmax(scores.map((score, place) => (place > row ? HIDDEN : score)));

/** The rows of `lists`, blended: `shares @ lists`. */
export const blend = (shares: readonly number[], lists: readonly (readonly number[])[]): number[] =>
  lists[0].map((_, i) => shares.reduce((sum, share, row) => sum + share * lists[row][i], 0));

/**
 * What each block's 64 × 192 table makes of each character: 64 numbers for its
 * queries, then 64 for its keys, then 64 for its values. A head has 16 of each.
 */
export function run(weights: ModelParamData, ids: readonly number[]): { made: Float32Array[]; out: Float32Array } {
  const n = ids.length;
  const made: Float32Array[] = [];
  let x = embeddingGather(Int32Array.from(ids), n, weights.wte, weights.wpe, vocabSize, dModel);
  for (const block of weights.blocks) {
    const qkv = matmul(layerNorm(x, block.ln1Gamma, block.ln1Beta, n, dModel), block.wQKV, n, dModel, 3 * dModel);
    made.push(qkv);
    x = residualAdd(x, matmul(causalSdpa(qkv, 1, n, dModel, nHead), block.wAttnOut, n, dModel, dModel));
    const wide = gelu(matmul(layerNorm(x, block.ln2Gamma, block.ln2Beta, n, dModel), block.wFFN1, n, dModel, dFF));
    x = residualAdd(x, matmul(wide, block.wFFN2, n, dFF, dModel));
  }
  return { made, out: x };
}

type Role = 'query' | 'key' | 'value';
const ROLES: Role[] = ['query', 'key', 'value'];

/** The 16 numbers that head `head` has for the character at `place`. */
export function numbersOf(made: Float32Array, role: Role, head: number, place: number): number[] {
  const from = (3 * place + ROLES.indexOf(role)) * dModel + head * WIDTH;
  return Array.from(made.subarray(from, from + WIDTH));
}

/** What the character at `row` scores with every character, already divided by √16. Nothing is hidden yet. */
export function scoresOf(made: Float32Array, head: number, row: number): number[] {
  const query = numbersOf(made, 'query', head, row);
  return Array.from({ length: made.length / (3 * dModel) }, (_, place) => {
    const key = numbersOf(made, 'key', head, place);
    return query.reduce((sum, q, i) => sum + q * key[i], 0) / Math.sqrt(WIDTH);
  });
}

let download: Promise<ModelParamData> | undefined;

/** The finished model that ships with the course, 824 KB. Asks once, and again if that didn't work. */
export function trainedModel(): Promise<ModelParamData> {
  download ??= fetch('/m18/reference.bin')
    .then(async (response) => {
      if (!response.ok) throw new Error(`reference.bin: ${response.status}`);
      return readCheckpoint(await response.arrayBuffer(), M18_CONFIG).params;
    })
    .catch((e: unknown) => {
      download = undefined;
      throw e;
    });
  return download;
}

/** The model this learner trained in module 18, when this browser has kept one. */
export async function ownModel(): Promise<ModelParamData | null> {
  try {
    const { savedModel } = await import('../../lib/m18/saved');
    const saved = await savedModel();
    return saved && readCheckpoint(saved.file, M18_CONFIG).params;
  } catch {
    return null;
  }
}
