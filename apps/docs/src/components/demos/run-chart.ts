/** The recorded runs in training-runs.ts, turned into what LossChart draws. */

export interface TrainingRun {
  steps: number;
  /** In hundredths, at 251 steps from the first to the last. Each is the loss that step was taken with. */
  loss: (number | null)[];
  /** In hundredths, measured 21 times along the way on text the model never trains on. Null once a run has broken off. */
  heldOut: (number | null)[];
}

/** A loss for every step. Between two recorded ones it goes straight, and where a run broke off there is no number. */
export function everyStep({ steps, loss }: TrainingRun): number[] {
  const apart = steps / (loss.length - 1);
  return Array.from({ length: steps }, (_, step) => {
    const k = Math.floor(step / apart);
    const [here, there] = [loss[k], loss[k + 1]];
    if (here === null) return NaN;
    if (step === k * apart) return here / 100;
    if (there === null) return NaN;
    // The last one was recorded one step early, because there is no step 2,000 after step 1,999.
    const next = Math.min((k + 1) * apart, steps - 1);
    return (here + ((step - k * apart) / (next - k * apart)) * (there - here)) / 100;
  });
}

/**
 * The same, to draw in a chart that goes up to `top`. A run that climbs out of it and never comes back
 * ends at the edge. Without this its line would run along the edge until it broke off.
 */
export function drawn(run: TrainingRun, top: number): number[] {
  const values = everyStep(run);
  const inside = values.findLastIndex((loss) => loss <= top);
  if (inside === values.length - 1) return values;
  // LossChart averages over a hundredth of the steps on both sides, so the line needs that many above the edge.
  const last = inside + 1 + Math.round(run.steps / 100);
  return values.map((loss, step) => (step <= inside ? Math.min(loss, 2 * top) : step <= last ? 2 * top : NaN));
}

/** The held-out losses it had while it lasted. */
export const heldOut = ({ steps, heldOut: losses }: TrainingRun): { step: number; loss: number }[] =>
  losses.flatMap((loss, k) => (loss === null ? [] : [{ step: (k * steps) / (losses.length - 1), loss: loss / 100 }]));

/** Where the held-out loss was lowest, as a place in that list. */
export const lowest = (run: TrainingRun): number => heldOut(run).reduce((best, { loss }, k, all) => (loss < all[best].loss ? k : best), 0);

/** The last held-out loss, or null if the run didn't make it to the end. */
export const ending = ({ heldOut: losses }: TrainingRun): number | null => {
  const last = losses[losses.length - 1];
  return last === null ? null : last / 100;
};

/** The highest loss anywhere in it. */
export const highest = ({ loss, heldOut: losses }: TrainingRun): number => Math.max(...[...loss, ...losses].map((one) => one ?? 0)) / 100;
