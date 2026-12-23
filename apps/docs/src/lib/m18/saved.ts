// The model the learner trained stays in this browser, so the later lessons can
// use it. It is a file, and the browser's cache is where a page keeps files.
import { CHECKPOINT_FORMAT, M18_CONFIG, vocabHash, writeCheckpoint } from './engine';
import { VOCAB } from './text';
import type { RunLog } from './train';

const SHELF = 'tinker-m18';
const FILE = '/m18/mine.bin';
const LOG = '/m18/mine.json';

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

/** False when this browser won't store it, as in some private windows. */
export async function keepModel(file: Blob, run: RunLog | null): Promise<boolean> {
  try {
    const shelf = await caches.open(SHELF);
    await shelf.put(FILE, new Response(file));
    if (run) await shelf.put(LOG, Response.json(run));
    else await shelf.delete(LOG);
    return true;
  } catch {
    return false;
  }
}

export async function savedModel(): Promise<Saved | null> {
  try {
    const shelf = await caches.open(SHELF);
    const [file, log] = await Promise.all([shelf.match(FILE), shelf.match(LOG)]);
    return file ? { file: await file.arrayBuffer(), run: log ? await log.json() : null } : null;
  } catch {
    return null;
  }
}
