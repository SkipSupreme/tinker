import { describe, expect, it } from 'vitest';
import { frac, gcd, plain, sum, term, tidy, wholeGrid } from './algebra';

describe('algebra the way a person writes it', () => {
  it('trims decimals and never shows a negative zero', () => {
    expect([tidy(2.5), tidy(3), tidy(1 / 3), tidy(-0), tidy(-0.001), tidy(0.1 + 0.2)]).toEqual(['2.5', '3', '0.33', '0', '0', '0.3']);
  });

  it('finds the biggest shared factor, never negative', () => {
    expect([gcd(12, 18), gcd(-4, 6), gcd(6, -4), gcd(7, 0), gcd(0, 0)]).toEqual([6, 2, 2, 7, 0]);
  });

  it('uses a real minus sign in ordinary text', () => {
    expect([plain(-2.5), plain(3), plain(-0)]).toEqual(['−2.5', '3', '0']);
  });

  it('puts fractions in lowest terms with the sign in front', () => {
    expect([frac(3, 4), frac(-2, 4), frac(2, -4), frac(-6, -3), frac(0, -5)]).toEqual(['\\tfrac{3}{4}', '-\\tfrac{1}{2}', '-\\tfrac{1}{2}', '2', '0']);
  });

  it('hides a 1, and drops the letter with a 0', () => {
    expect([term('1', 'x'), term('-1', 'x'), term('0', 'x'), term('2.5', 'y')]).toEqual(['x', '-x', '0', '2.5y']);
  });

  it('turns plus a negative into minus, and leaves zeros out', () => {
    expect(sum('2x', '-y', '5')).toBe('2x - y + 5');
    expect(sum('0', '-3y', '0')).toBe('-3y');
    expect(sum('0', '0')).toBe('0');
  });
});

it('puts a grid line at every whole number inside the chart, and none outside it', () => {
  const lines = wholeGrid({ x: [-1, 2], y: [-0.5, 1.5] });
  expect(lines.filter((l) => l.point1[0] === l.point2[0]).map((l) => l.point1[0])).toEqual([-1, 0, 1, 2]);
  expect(lines.filter((l) => l.point1[1] === l.point2[1]).map((l) => l.point1[1] + 0)).toEqual([0, 1]);
});
