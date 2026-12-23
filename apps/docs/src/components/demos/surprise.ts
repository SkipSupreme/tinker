/**
 * Shared by the module 9 widgets, so they can't disagree about units.
 * Everything is in bits unless its name says nats.
 */
export const BITS_PER_NAT = Math.LOG2E;
export const NATS_PER_BIT = Math.LN2;

/** How surprised you are when something happens that you gave a chance of p. Never happens, and it's infinite. */
export const surprise = (p: number): number => (p > 0 ? Math.max(0, -Math.log2(p)) : Infinity);

/** Your average surprise when things happen as often as `truth` says and you expected `model`. */
export const crossEntropy = (truth: readonly number[], model: readonly number[]): number =>
  // What never happens never surprises anyone, so a truth of 0 adds nothing, even next to a model of 0.
  truth.reduce((sum, p, i) => (p > 0 ? sum + p * surprise(model[i]) : sum), 0);

export const entropy = (truth: readonly number[]): number => crossEntropy(truth, truth);

export function softmax(scores: readonly number[]): number[] {
  // Taking the highest score off first changes nothing, and keeps e^z from getting too big to hold.
  const top = Math.max(...scores);
  const powers = scores.map((z) => Math.exp(z - top));
  const total = powers.reduce((a, b) => a + b, 0);
  return powers.map((w) => w / total);
}

/**
 * Chances are drawn as a strip of length 1, cut in places. Cuts are counted in
 * fortieths, so the pieces are short decimals and add up to exactly 1.
 */
export const FINEST = 40;

export const pieces = (cuts: readonly number[]): number[] =>
  [...cuts, FINEST].map((cut, i) => (cut - (cuts[i - 1] ?? 0)) / FINEST);

export const cutsFor = (chances: readonly number[]): number[] =>
  chances.slice(0, -1).map((_, i) => Math.round(FINEST * chances.slice(0, i + 1).reduce((a, b) => a + b, 0)));

/** Moves one cut to `x` along the strip. Any others in the way get pushed along. */
export function moveCut(cuts: readonly number[], which: number, x: number): number[] {
  const to = Math.min(FINEST, Math.max(0, Math.round(x * FINEST)));
  return cuts.map((cut, i) => (i < which ? Math.min(cut, to) : i > which ? Math.max(cut, to) : to));
}

/** Moves labels sideways, as little as it takes to put them `gap` apart between `low` and `high`. */
export function spread(wanted: readonly number[], gap: number, low: number, high: number): number[] {
  const push = (at: number[]): number[] => {
    for (let i = 0; i < at.length; i++) at[i] = Math.max(at[i], i ? at[i - 1] + gap : low);
    for (let i = at.length - 1; i >= 0; i--) at[i] = Math.min(at[i], i < at.length - 1 ? at[i + 1] - gap : high);
    return at;
  };
  const fromLeft = push([...wanted]);
  const fromRight = push(wanted.map((x) => low + high - x).reverse()).map((x) => low + high - x).reverse();
  // Both keep the labels apart, and so does halfway between them.
  return fromLeft.map((x, i) => (x + fromRight[i]) / 2);
}
