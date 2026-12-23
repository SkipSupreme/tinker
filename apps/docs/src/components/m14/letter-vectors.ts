import type { Packed } from './weights';

/**
 * The rows of the 26 small letters in the embedding table of the model that module 18 falls
 * back to (public/m18/reference.bin). It trained on the plays for 2,000 steps, and nobody
 * told it anything about letters.
 */
export const VECTORS: Packed = { columns: 64, step: 0.003564, bytes: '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' };

/**
 * Where each of them lands on a flat map, a to z. The two directions are the ones in which
 * the 26 differ most. Together they hold 26% of the differences (as squared distances).
 */
export const MAP: readonly (readonly [x: number, y: number])[] = [
  [-0.500, 0.430], [0.079, -0.218], [0.259, -0.220], [0.066, -0.354], [-0.605, 0.183], [0.013, -0.276],
  [0.096, -0.361], [-0.249, 0.132], [-0.589, 0.422], [0.576, 0.284], [0.255, -0.083], [-0.163, -0.167],
  [-0.018, -0.250], [-0.091, -0.387], [-0.486, 0.478], [0.191, -0.203], [0.705, 0.113], [-0.164, -0.102],
  [-0.241, -0.569], [-0.209, -0.486], [-0.316, 0.423], [0.414, 0.129], [-0.162, 0.007], [0.698, 0.266],
  [-0.390, 0.253], [0.831, 0.558],
];
