// The capstone model. It has 206,016 parameters:
//   196,608  in the blocks, 12 · d² each
//     4,160  token embedding, used again as the output layer
//     4,096  learned positions
//     1,152  nine LayerNorms with a gain and a bias each

export interface ModelConfig {
  readonly vocabSize: number; // V
  readonly contextLen: number; // T
  readonly dModel: number; // d
  readonly nHead: number;
  readonly nLayer: number;
  readonly dFF: number; // 4 · d typically
}

export const M18_CONFIG: ModelConfig = {
  vocabSize: 65,
  contextLen: 64,
  dModel: 64,
  nHead: 4,
  nLayer: 4,
  dFF: 256,
} as const;

export function dHead(cfg: ModelConfig): number {
  return cfg.dModel / cfg.nHead;
}
