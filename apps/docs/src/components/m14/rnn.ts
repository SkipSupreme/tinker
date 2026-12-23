import { softmax } from '../demos/surprise';
import { RNN } from './rnn-net';
import { layer, unpack } from './weights';

const [Wx, Wh, [b], Wy] = [RNN.Wx, RNN.Wh, RNN.b, RNN.Wy].map(unpack);

/** How many numbers it remembers in. */
export const SIZE = Wh.length;

/** One letter: h = tanh(x @ Wx + h @ Wh + b). The x is one-hot, so x @ Wx is a row of Wx. */
export const read = (h: readonly number[], id: number): number[] => layer(h, Wh, b).map((z, j) => Math.tanh(z + Wx[id][j]));

/** The memory after each letter. It starts out as zeros. */
export function readAll(ids: readonly number[]): number[][] {
  let h: readonly number[] = Array<number>(SIZE).fill(0);
  return ids.map((id) => (h = read(h, id)) as number[]);
}

/** The chances of what comes next, given the memory. */
export const guess = (h: readonly number[]): number[] => softmax(layer(h, Wy));

/**
 * How much of a small nudge to the memory is left 0 to 20 letters later. For a nudge in any
 * direction that's the size of the product of the slopes, |J| / sqrt(64), averaged over
 * 4,000 places in the plays it wasn't trained on.
 */
export const KEPT = [
  1, 0.697, 0.47, 0.303, 0.193, 0.123, 0.0783, 0.0502, 0.0321, 0.0206, 0.0133, 0.00855, 0.00549, 0.00353, 0.00226, 0.00145,
  0.000935, 0.000602, 0.000386, 0.000247, 0.000158,
] as const;
