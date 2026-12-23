import { describe, expect, it } from 'vitest';
import { cutOff, decimal, frac, gcd, goesOn, inBrackets, lowest, plain, spoken, sum, term, tidy, wholeGrid } from './algebra';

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

  it('finds the lowest terms, with any minus on top and no negative zero', () => {
    expect([lowest(18, 24), lowest(2, -4), lowest(-6, -3), lowest(10, 5), lowest(0, -5)]).toEqual([[3, 4], [-1, 2], [2, 1], [2, 1], [0, 1]]);
  });

  it('puts brackets around a negative number and leaves the others alone', () => {
    expect([inBrackets(-3), inBrackets(3), inBrackets(0), inBrackets(frac(-1, 2)), inBrackets(plain(-3))]).toEqual(['(-3)', '3', '0', '(-\\tfrac{1}{2})', '(−3)']);
  });

  it('says a minus sign out loud', () => {
    expect([spoken(-2.4), spoken(3), spoken('-0.3333…')]).toEqual(['negative 2.4', '3', 'negative 0.3333…']);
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

describe('decimals', () => {
  it.each([
    [3, 8, '0.375'], [1, 32, '0.03125'], [1, 8192, '0.0001220703125'], [9999, 10_000, '0.9999'],
    // Not in lowest terms, so the 3 in the bottom number doesn't matter.
    [6, 12, '0.5'], [8, 4, '2'], [0, 7, '0'],
  ])('writes %d ÷ %d in full, because it ends', (top, bottom, all) => {
    expect(decimal(top, bottom)).toBe(all);
    expect(goesOn(top, bottom)).toBe(false);
  });

  it.each([[1, 3, '0.3333…'], [2, 3, '0.6666…'], [7, 12, '0.5833…'], [1, 300, '0.0033…'], [8, 3, '2.6666…'], [1, 9999, '0.0001…']])('cuts off %d ÷ %d, which goes on', (top, bottom, start) => {
    expect(decimal(top, bottom)).toBe(start);
    expect(goesOn(top, bottom)).toBe(true);
  });

  it('cuts where it is told to, and never rounds', () => {
    expect([decimal(100, 3, 2), decimal(200, 3, 2), cutOff(-2 / 3), cutOff(0.99999)]).toEqual(['33.33…', '66.66…', '-0.6666…', '0.9999…']);
  });
});

it('puts a grid line at every whole number inside the chart, and none outside it', () => {
  const lines = wholeGrid({ x: [-1, 2], y: [-0.5, 1.5] });
  expect(lines.filter((l) => l.point1[0] === l.point2[0]).map((l) => l.point1[0])).toEqual([-1, 0, 1, 2]);
  expect(lines.filter((l) => l.point1[1] === l.point2[1]).map((l) => l.point1[1] + 0)).toEqual([0, 1]);
});
