import { describe, expect, it } from 'vitest';
import { step, waveAt, type Rider } from './surf';

const wave = { length: 600, height: 50, origin: 700 };

describe('waveAt', () => {
  it('reports the slope of the height it draws', () => {
    const dx = 1e-3;
    for (const x of [410, 555, 700, 812, 990]) {
      const rise = waveAt(wave, x + dx, 2).height - waveAt(wave, x - dx, 2).height;
      expect(waveAt(wave, x, 2).slope).toBeCloseTo(rise / (2 * dx), 5);
    }
  });

  it('has a valley at its origin', () => {
    const bottom = waveAt(wave, 700, 0).height;
    expect(waveAt(wave, 700, 0).slope).toBeCloseTo(0);
    for (const x of [640, 670, 730, 760]) expect(waveAt(wave, x, 0).height).toBeGreaterThan(bottom);
  });
});

describe('step', () => {
  const settle = (rider: Rider, seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) rider = step(wave, rider, 1 / 60, 0, [300, 1100]);
    return rider;
  };

  it.each([520, 610, 860])('slides from %i to the bottom of the valley', (x) => {
    const rested = settle({ x, v: 0 }, 14);
    expect(rested.x).toBeCloseTo(700, 0);
    expect(Math.abs(rested.v)).toBeLessThan(1);
  });

  it('never leaves the range it is given', () => {
    let rider: Rider = { x: 1000, v: 5000 };
    for (let i = 0; i < 300; i++) {
      rider = step(wave, rider, 1 / 60, 0, [300, 1100]);
      expect(rider.x).toBeGreaterThanOrEqual(300);
      expect(rider.x).toBeLessThanOrEqual(1100);
    }
  });
});
