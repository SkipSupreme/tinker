import { cosineLR, getBatch, seededInitWeights, seededRng, type CorpusBundle, type Engine } from './engine';
import { onGpu } from './model';
import { write, type Knobs } from './sampler';
import { decode, encode } from './text';

/** Everything that decides how a run goes. On one GPU, the same recipe always ends in the same weights. */
export interface Recipe {
  seed: string;
  /** The learning rate at its highest. It ends at a tenth of this. */
  lr: number;
  /** Steps it takes to get up there. */
  warmup: number;
  steps: number;
  /** Pieces of text per step, 64 characters each. */
  batch: number;
  /** Read only this many characters of the training text. No piece reaches the last one. */
  text?: number;
  /** A real bug people write: the answer to each question is the question itself. */
  unshifted?: boolean;
}

export const RECIPE: Recipe = { seed: 'hamlet', lr: 3e-3, warmup: 100, steps: 2000, batch: 32 };

/** What someone typed as a seed, without characters nobody can see. In a file each of those takes six bytes, and the header has 512. */
export const readSeed = (typed: string): string => typed.replace(/[\p{Cc}\p{Cf}\p{Cs}]/gu, '').trim() || RECIPE.seed;

const ADAMW = { beta1: 0.9, beta2: 0.95, eps: 1e-8, lambda: 0.1, clipNorm: 1 };
const PROMPT = 'ROMEO:\n';
const KNOBS: Knobs = { temperature: 0.8, topK: 65, topP: 1 };

/** A look at the model partway: its loss on text it never trains on, and what it writes. */
export interface Stop {
  step: number;
  loss: number;
  text: string;
}

/** What is left of a run once the GPU has let go of it. */
export interface RunLog {
  recipe: Recipe;
  /** The training loss of every step. */
  loss: number[];
  stops: Stop[];
}

/** Close together at the start, where everything happens. */
export const stopsFor = (steps: number): number[] => [0, 0.0125, 0.025, 0.05, 0.1, 0.2, 0.35, 0.5, 0.75, 1].map((part) => Math.round(part * steps));

export type TrainEvent =
  | { kind: 'step'; loss: number }
  /** The look it is taking, one letter further on. */
  | { kind: 'writing'; stop: Stop }
  | { kind: 'stop'; stop: Stop };

/** How many pieces of the last tenth the dots are measured on. */
const HELD_OUT = 640;

/** Loss on the last tenth of the text. Every run and every recipe is measured on the same pieces of it. */
export async function heldOutLoss(engine: Engine, corpus: CorpusBundle, batch: number): Promise<number> {
  const batches = HELD_OUT / batch;
  const where = seededRng('held out');
  let total = 0;
  for (let i = 0; i < batches; i++) {
    const { x, y } = getBatch(corpus.valIds, batch, engine.cfg.contextLen, where);
    total += await engine.valLoss(x, y);
  }
  return total / batches;
}

export interface Plan {
  /** Steps to stop at and look. With any at all, the last step is one too. */
  stops?: number[];
  /** Asked before every step. True ends the run there. */
  enough?: () => boolean;
}

/**
 * Trains a fresh model, one event at a time. Nothing happens on the GPU until
 * the next event is asked for, so to pause is to wait and to give up is to
 * leave the loop.
 */
export async function* train(engine: Engine, corpus: CorpusBundle, recipe: Recipe, { stops = [], enough = () => false }: Plan = {}): AsyncGenerator<TrainEvent> {
  const { seed, lr, warmup, steps, batch } = recipe;
  const text = recipe.text ? corpus.trainIds.subarray(0, recipe.text) : corpus.trainIds;
  engine.loadParameters(seededInitWeights(engine.cfg, seed));
  engine.initTraining(batch);
  // The first pieces of text reuse the numbers that drew the first weights.
  // It does no harm, and changing it would change every run we recorded.
  const where = seededRng(seed);

  for (let step = 0; ; step++) {
    const last = step === steps || enough();
    if (stops.includes(step) || (last && stops.length > 0)) {
      let stop: Stop = { step, loss: await heldOutLoss(engine, corpus, batch), text: PROMPT };
      // The same prompt and the same dice every time, so only the model differs.
      for await (const { id } of write(onGpu(engine), encode(PROMPT), 240, KNOBS, seededRng(`${seed}:text`))) {
        stop = { ...stop, text: stop.text + decode([id]) };
        yield { kind: 'writing', stop };
      }
      yield { kind: 'stop', stop };
    }
    // Someone may have said so while it was writing.
    if (last || enough()) return;
    const { x, y } = getBatch(text, batch, engine.cfg.contextLen, where);
    const loss = await engine.trainStep(x, recipe.unshifted ? x : y, cosineLR(step, warmup, steps, lr, lr / 10), ADAMW);
    yield { kind: 'step', loss };
    if (!Number.isFinite(loss)) return;
  }
}
