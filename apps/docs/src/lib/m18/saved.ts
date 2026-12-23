// The model the learner trained stays in this browser, so the later lessons can
// use it. It is a file, and the browser's cache is where a page keeps files.
import { CHECKPOINT_FORMAT, M18_CONFIG, vocabHash, writeCheckpoint } from './engine';
import { VOCAB } from './text';
import type { RunLog } from './train';

const SHELF = 'tinker-m18';
const MINE = '/m18/mine';

export interface Saved {
  file: ArrayBuffer;
  /** Missing when the model came from a file. */
  run: RunLog | null;
}

export async function toFile(weights: Float32Array, { recipe, loss, stops }: RunLog): Promise<Blob> {
  return writeCheckpoint(weights, {
    format: CHECKPOINT_FORMAT,
    config: M18_CONFIG,
    seed: recipe.seed,
    vocabHash: await vocabHash(VOCAB),
    iter: loss.length,
    valLoss: stops.at(-1)!.loss,
    createdAt: new Date().toISOString(),
  });
}

export const fileName = (seed: string, steps: number): string => `${['tinker', ...(seed.match(/[\p{L}\p{M}\p{N}_]+/gu) ?? []), steps].join('-')}.bin`;

/** False when this browser won't store it, as in some private windows. */
export async function keepModel(file: Blob, run: RunLog | null): Promise<boolean> {
  // One record, so the model and its log always come from the same run.
  const record = new FormData();
  record.set('file', file);
  if (run) record.set('run', JSON.stringify(run));
  try {
    const shelf = await caches.open(SHELF);
    await shelf.put(MINE, new Response(record));
    return true;
  } catch {
    return false;
  }
}

export async function savedModel(): Promise<Saved | null> {
  try {
    const shelf = await caches.open(SHELF);
    const record = await (await shelf.match(MINE))?.formData();
    const file = record?.get('file');
    const run = record?.get('run');
    return file instanceof Blob ? { file: await file.arrayBuffer(), run: readLog(run) } : null;
  } catch {
    return null;
  }
}

/** The log is only for the chart, so a model is still good without one. */
function readLog(run: FormDataEntryValue | null | undefined): RunLog | null {
  try {
    return typeof run === 'string' ? (JSON.parse(run) as RunLog) : null;
  } catch {
    return null;
  }
}
