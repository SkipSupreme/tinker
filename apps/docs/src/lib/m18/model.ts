import { cpuForward, Engine, M18_CONFIG, readCheckpoint, vocabHash, type CheckpointMeta, type EngineCore, type ModelParamData } from './engine';
import type { Next } from './sampler';
import { VOCAB } from './text';

const { contextLen: T, vocabSize: V } = M18_CONFIG;

/** A GPU engine, or null where the browser has no GPU to give. */
export async function startEngine(): Promise<Engine | null> {
  try {
    return await Engine.create(M18_CONFIG);
  } catch (e) {
    console.warn(e);
    return null;
  }
}

export const onGpu = (engine: EngineCore): Next => async (ids) => {
  const seen = ids.slice(-T);
  // The model only looks back, so the empty places after the text change nothing.
  const context = new Int32Array(T);
  context.set(seen);
  const scores = await engine.forward(context, 1);
  return scores.slice((seen.length - 1) * V, seen.length * V);
};

/** The same arithmetic in plain JavaScript. About ten times slower, and it runs anywhere. */
export const onCpu = (weights: ModelParamData): Next => async (ids) => {
  await new Promise((resolve) => setTimeout(resolve));
  const seen = Int32Array.from(ids.slice(-T));
  return cpuForward(weights, seen, { ...M18_CONFIG, contextLen: seen.length }, 1).slice(-V);
};

export interface OpenModel {
  next: Next;
  close(): void;
}

export async function openModel(weights: ModelParamData): Promise<OpenModel> {
  const engine = await startEngine();
  if (!engine) return { next: onCpu(weights), close() {} };
  engine.loadParameters(weights);
  return { next: onGpu(engine), close: () => engine.destroy() };
}

export interface ModelFile {
  weights: ModelParamData;
  meta: CheckpointMeta;
}

/** Throws for anything that isn't one of this course's models. */
export async function openFile(file: ArrayBuffer): Promise<ModelFile> {
  const { params, meta } = readCheckpoint(file, M18_CONFIG);
  // The same sizes with another alphabet would open fine and write nonsense.
  if (meta.vocabHash !== (await vocabHash(VOCAB))) throw new Error('This model learned a different alphabet.');
  return { weights: params, meta };
}

/** The finished model that ships with the course, trained by scripts/m18/record-run.mjs. */
export async function referenceModel(): Promise<ModelFile> {
  const response = await fetch('/m18/reference.bin');
  if (!response.ok) throw new Error(`reference.bin: ${response.status}`);
  return openFile(await response.arrayBuffer());
}

/** Twelve digits that change if any one of the weights does. */
export async function fingerprint(flat: Float32Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', flat as Float32Array<ArrayBuffer>);
  const hex = Array.from(new Uint8Array(digest, 0, 6), (b) => b.toString(16).padStart(2, '0')).join('');
  return hex.match(/.{4}/g)!.join(' ');
}
