import { describe, expect, it } from 'vitest';
import type { Vec2 } from 'svelte-mafs';
import { HILL, HILL_LINES, MAP, heightAt, levelLine, multiples, placeAt, riseAlong, slopesAt, type Ground } from './height-map';

const SADDLE: Ground = { top: 0, xx: 1, xy: 0, yy: -1 };
/** Every spot an svg path visits. */
const spots = (d: string): Vec2[] => d.split(/[ML]/).slice(1).map((pair) => {
  const [x, y] = pair.split(' ').map(Number);
  return [x, y];
});

describe('the hill', () => {
  it('has the heights and slopes the lessons say it has', () => {
    expect(heightAt(HILL, [0, 0])).toBe(4);
    expect(heightAt(HILL, [1, 0])).toBe(3);
    expect(slopesAt(HILL, [1, 0])).toEqual([-2, 1]);
  });

  it('has slopes that match a small step in each direction', () => {
    const h = 1e-6;
    for (const [x, y] of [[1, 0], [-1.8, 1], [0.3, -0.7]] as Vec2[]) {
      const [east, north] = slopesAt(HILL, [x, y]);
      expect((heightAt(HILL, [x + h, y]) - heightAt(HILL, [x - h, y])) / (2 * h)).toBeCloseTo(east, 6);
      expect((heightAt(HILL, [x, y + h]) - heightAt(HILL, [x, y - h])) / (2 * h)).toBeCloseTo(north, 6);
    }
  });

  it('has a line for every whole height on the map', () => {
    const corners = MAP.viewBox.x.flatMap((x) => MAP.viewBox.y.map((y) => heightAt(HILL, [x, y])));
    expect(HILL_LINES[0].level).toBeLessThan(Math.min(...corners));
    expect(HILL_LINES.at(-1)!.level).toBe(HILL.top - 1);
  });
});

describe('a line of equal height', () => {
  it('stays at its height', () => {
    for (const p of spots(levelLine(HILL, 1))) expect(heightAt(HILL, p)).toBeCloseTo(1, 9);
  });

  it('comes in two pieces on a saddle, and both stop at the reach', () => {
    const d = levelLine(SADDLE, 1, 3);
    const joined = d.match(/M/g)!.length;
    // The piece on the right starts and ends the walk around, so it is drawn in two halves.
    expect(joined).toBe(3);
    for (const p of spots(d)) {
      expect(heightAt(SADDLE, p)).toBeCloseTo(1, 9);
      expect(Math.hypot(...p)).toBeLessThanOrEqual(3);
    }
  });

  it('is nowhere above the top', () => {
    expect(placeAt(HILL, 5, 0)).toBeNull();
    expect(levelLine(HILL, 5)).toBe('');
  });

  it('can be drawn somewhere else, for a map that is zoomed in', () => {
    const [x, y] = spots(levelLine(HILL, 3, 9, ([a, b]) => [(a - 1) * 8, b * 8]))[0];
    expect([x, y]).toEqual([0, 0]);
  });
});

it('rises by the square of the distance', () => {
  expect(riseAlong(HILL, 0)).toBe(-1);
  expect(heightAt(HILL, [3, 0]) - HILL.top).toBe(9 * riseAlong(HILL, 0));
});

it('lists multiples without stepping past either end', () => {
  expect(multiples(1, -2.5, 1)).toEqual([-2, -1, 0, 1]);
  expect(multiples(0.5, 0.2, 1.4)).toEqual([0.5, 1]);
});
