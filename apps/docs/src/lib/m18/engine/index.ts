export { M18_CONFIG, dHead } from './config';
export type { ModelConfig } from './config';

export { Engine, SOURCES, debugInitWeights, seededInitWeights, cosineLR } from './engine';
export type {
  Tensor, BlockParams, ModelParams, ModelParamData, BlockParamData, F32, KernelSources,
} from './engine';

export type { EngineCore } from './core';

export { seededRng, cyrb128, sfc32 } from './rng';
export { loadTinyShakespeare, getBatch } from './data';
export type { CorpusBundle } from './data';

export {
  writeCheckpoint, readCheckpoint, vocabHash, CHECKPOINT_FORMAT,
  flattenParams, unflattenParams, paramElementCount,
} from './checkpoint';
export type { CheckpointMeta } from './checkpoint';

export * as cpu from './cpu/twins';
export { cpuForward } from './cpu/forward';
