/** The numbers of a small trained network, packed so that they fit in the page. */

/** A matrix, row by row, with a signed byte for each number. `step` is what one step of the byte is worth. */
export interface Packed {
  columns: number;
  step: number;
  bytes: string;
}

export function unpack({ columns, step, bytes }: Packed): number[][] {
  const numbers = Array.from(atob(bytes), (c) => ((c.charCodeAt(0) << 24) >> 24) * step);
  return Array.from({ length: numbers.length / columns }, (_, row) => numbers.slice(row * columns, (row + 1) * columns));
}

/** `x @ W + b`. Rows, like everywhere in the course. */
export const layer = (x: readonly number[], W: readonly (readonly number[])[], b?: readonly number[]): number[] =>
  W[0].map((_, j) => x.reduce((sum, value, i) => sum + value * W[i][j], b?.[j] ?? 0));
