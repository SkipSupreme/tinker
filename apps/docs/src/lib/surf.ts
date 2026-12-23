/**
 * The wave the otter surfs on the home page. All lengths are px, heights point
 * up, and x and y share one scale, so `slope` is the real rise over run.
 */
export interface Wave {
  /** Crest to crest. */
  length: number;
  /** Mean water to crest, roughly. */
  height: number;
  /** x of a valley. */
  origin: number;
}

export interface Rider {
  x: number;
  /** px per second. */
  v: number;
}

const GRAVITY = 1500;
const DRAG = 0.9;

export function waveAt(wave: Wave, x: number, time: number): { height: number; slope: number } {
  const k = (2 * Math.PI) / wave.length;
  const swell = wave.height * (1 + 0.1 * Math.sin(time * 0.9));
  const ripple = wave.height * 0.16;
  const u = k * (x - wave.origin);
  // The ripple is even about the valley, so the valley stays exactly at origin.
  return {
    height: -swell * Math.cos(u) + ripple * Math.cos(2 * u),
    slope: k * (swell * Math.sin(u) - 2 * ripple * Math.sin(2 * u)),
  };
}

/** One step of sliding downhill: accelerate by -slope, lose a little to drag. */
export function step(wave: Wave, rider: Rider, dt: number, time: number, [lo, hi]: [number, number]): Rider {
  const { slope } = waveAt(wave, rider.x, time);
  // Gravity acts along the surface, so the pull along x is slope / (1 + slope²).
  const v = (rider.v - (GRAVITY * slope * dt) / (1 + slope * slope)) * Math.exp(-DRAG * dt);
  const x = rider.x + v * dt;
  if (x <= lo) return { x: lo, v: Math.max(0, v) };
  if (x >= hi) return { x: hi, v: Math.min(0, v) };
  return { x, v };
}
