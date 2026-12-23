/** How many numbers a transformer has to learn, part by part. budget.test.ts checks it against the file of the trained model. */

export interface Shape {
  /** Different tokens it knows. */
  vocab: number;
  /** Places in the longest text it can read. */
  context: number;
  /** Numbers in the row that stands for one token. */
  width: number;
  blocks: number;
  /** How many times wider the MLP is on the inside. */
  times: number;
  /** GPT-2 and GPT-3 add a bias after every matrix. The course's model doesn't. */
  biases?: boolean;
}

/** A scale and a shift for every number in the row. */
const norm = ({ width }: Shape): number => 2 * width;

/** The four matrices of one block. */
export function matrices(shape: Shape): { name: 'to queries, keys and values' | 'back into the row' | 'up' | 'down'; rows: number; cols: number }[] {
  const { width, times } = shape;
  return [
    { name: 'to queries, keys and values', rows: width, cols: 3 * width },
    { name: 'back into the row', rows: width, cols: width },
    { name: 'up', rows: width, cols: times * width },
    { name: 'down', rows: times * width, cols: width },
  ];
}

export interface Budget {
  tokens: number;
  positions: number;
  /** These three are over all the blocks together. */
  attention: number;
  mlp: number;
  /** With the last one. */
  norms: number;
  total: number;
}

export function budget(shape: Shape): Budget {
  const { vocab, context, width, blocks, biases } = shape;
  const [qkv, out, up, down] = matrices(shape).map(({ rows, cols }) => rows * cols + (biases ? cols : 0));
  const parts = {
    tokens: vocab * width,
    positions: context * width,
    attention: blocks * (qkv + out),
    mlp: blocks * (up + down),
    norms: (2 * blocks + 1) * norm(shape),
  };
  return { ...parts, total: Object.values(parts).reduce((a, b) => a + b) };
}

/** 206,016, then 124.4 million, then 174.6 billion. */
export function readable(n: number): string {
  if (n < 1e6) return n.toLocaleString('en-US');
  return n < 1e9 ? `${(n / 1e6).toFixed(1)} million` : `${(n / 1e9).toFixed(1)} billion`;
}
