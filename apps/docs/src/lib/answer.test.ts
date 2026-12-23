import { describe, expect, it } from 'vitest';
import { findMistake, gradeNumber, readNumber } from './answer';

describe('readNumber', () => {
  it.each([
    ['3', 3], ['-2', -2], ['−2', -2], ['+4', 4], ['0.75', 0.75], ['.75', 0.75], ['0,75', 0.75], ['12,5', 12.5], ['1,00', 1], ['5.', 5],
    ['1,000', 1000], ['1,234,567', 1234567], ['1,234.5', 1234.5], ['3/4', 0.75], ['-3/4', -0.75], ['3 / 4', 0.75], ['3/-4', -0.75],
    ['1 1/2', 1.5], ['1 1 / 2', 1.5], ['-1 1/2', -1.5], ['½', 0.5], ['1½', 1.5],
    ['1e-3', 0.001], ['2E3', 2000], ['5×10^-3', 0.005], ['5x10^-3', 0.005], ['5 * 10^3', 5000], ['10^-3', 0.001], ['10⁻³', 0.001], ['5×10⁻³', 0.005],
    ['π', Math.PI], ['pi/2', Math.PI / 2], ['3π/4', (3 * Math.PI) / 4], ['2 pi', 2 * Math.PI], ['2·π', 2 * Math.PI], ['3×pi', 3 * Math.PI],
    ['√2', Math.SQRT2], ['sqrt(2)', Math.SQRT2], ['√3/2', Math.sqrt(3) / 2], ['2√3', 2 * Math.sqrt(3)], ['e', Math.E], ['1/e', 1 / Math.E],
    ['e^2', Math.E ** 2], ['e²', Math.E ** 2], ['e**2', Math.E ** 2], ['e^-1', 1 / Math.E], ['e⁻¹', 1 / Math.E], ['e^(1/2)', Math.sqrt(Math.E)], ['2e^3', 2 * Math.E ** 3], ['1/e^2', Math.E ** -2], ['π²/6', Math.PI ** 2 / 6],
    ['5 x 10 ^ 3', 5000], ['10^ -3', 0.001],
    ['2 048', 2048], ['1 000 000', 1e6], ['2\u00a0048', 2048], ['2\u2009048.5', 2048.5], ['1 100/200', 1.5],
    ['x = 3', 3], ['x=-3', -3], ['  7  ', 7], ['1/√2', Math.SQRT1_2],
    ['(1/2)', 0.5], ['-(1/2)', -0.5], ['(-1/2)', -0.5], ['(3)/(4)', 0.75], ['(1 1/2)', 1.5], ['(2√3)/3', (2 * Math.sqrt(3)) / 3], ['1/(2π)', 1 / (2 * Math.PI)],
    ['75%', 0.75], ['0.75%', 0.0075], ['3/4%', 0.0075],
  ])('reads %s', (raw, value) => {
    expect(readNumber(raw)?.value).toBeCloseTo(value, 12);
  });

  it.each([['0.001', 3], ['1e-3', 3], ['1.5×10^-2', 3], ['2e3', 0], ['7', 0], ['3/4', null], ['75%', 2], ['37.5%', 3], ['3/4%', null]])('knows how many decimals %s has', (raw, decimals) => {
    expect(readNumber(raw)?.decimals).toBe(decimals);
  });

  it.each([
    '', 'abc', '3/', '/4', '1.2.3', '--2', '2 + 3 × 4', '2+3', '3*4', '3 - 1', '2^3', '12 bits', '3/0', 'sqrt', '(3', '2 04', '2 0488', '1,000 000',
    // Not finished.
    'e^', 'e^(2', 'e^x', '3*', '3·', '3×', '*π', '()', '(1/2', '1/2)',
    // An angle in degrees is some other number of radians, and no question asks for degrees.
    '1.0472°', '45°',
  ])('does not read %s', (raw) => {
    expect(readNumber(raw)).toBeNull();
  });
});

describe('gradeNumber', () => {
  it.each([
    ['3/4', 0.75, 0, 'right'], ['75%', 0.75, 0, 'right'], ['0.750', 0.75, 0, 'right'], ['1,000', 1000, 0, 'right'], ['6/2', 3, 0, 'right'],
    ['1/3', 0.3333, 0.001, 'right'], ['pi/2', 1.5708, 0.001, 'right'], ['9%', 0.09, 0, 'right'],
    ['0.693', 0.693147, 0.0001, 'right'], ['0.69', 0.693147, 0.0001, 'rounded'], ['0.7', 0.693147, 0.0001, 'close'],
    ['0.012', 0.01, 0.001, 'close'], ['-4', 4, 0, 'wrong-sign'], ['4/3', 0.75, 0, 'upside-down'], ['1.33', 0.75, 0, 'upside-down'], ['75', 0.75, 0, 'as-percent'],
    ['500', 5, 0, 'wrong'],
    // An exact answer has no neighbors.
    ['4.01', 4, 0, 'close'], ['0.99', 1, 0, 'close'], ['4.00', 4, 0, 'right'], ['3', 4, 0, 'wrong'],
    // Half the world writes 1.835 as 1,835, and an iPhone there has no other key.
    ['1,835', 1.835, 0.005, 'right'], ['1,835', 1835, 0, 'right'], ['1,835', 2, 0.01, 'wrong'], ['1,000', 1, 0, 'wrong'], ['1,500e1', 15, 0, 'right'], ['1,500e1', 15000, 0, 'right'],
    // Three quarters of π, whichever way they mean the slash.
    ['3/4π', 2.35619, 0.001, 'right'], ['3/4*π', 2.35619, 0.001, 'right'], ['3π/4', 2.35619, 0.001, 'right'], ['1/2π', 0.159155, 0.001, 'right'], ['3/(4π)', 2.35619, 0.001, 'wrong'],
    // Exactly at the edge still counts, whatever the floating point says.
    ['3.1', 3, 0.1, 'right'], ['2.9', 3, 0.1, 'right'], ['1.84', 1.835, 0.005, 'right'], ['1.83', 1.835, 0.005, 'right'], ['0.374', 0.3755, 0.0001, 'close'],
    // Counting one too many is not a rounding mistake.
    ['255', 256, 0, 'wrong'], ['2', 1, 0, 'wrong'], ['-1', 1, 0, 'wrong-sign'], ['2100', 2048, 20, 'close'], ['255.4', 256, 0, 'close'],
    // A percent sign divides by 100, whatever the answer is.
    ['0.75%', 0.75, 0, 'wrong'], ['3%', 3, 0, 'wrong'], ['625%', 625, 0, 'wrong'], ['300%', 3, 0, 'right'],
    ['9', 4, 0, 'wrong'], ['1', -1, 0, 'wrong-sign'], ['hello', 4, 0, 'unreadable'], ['0', 0, 0, 'right'], ['0.01', 0.0067, 0.0001, 'wrong'],
  ])('%s for %d (within %d) is %s', (raw, answer, tolerance, grade) => {
    expect(gradeNumber(raw, { answer, tolerance })).toBe(grade);
  });

  it.each([['37.5', 'right'], ['37.5%', 'right'], ['75/2', 'right'], ['0.375', 'wrong'], ['3750%', 'wrong'], ['0.375%', 'wrong'], ['-37.5%', 'wrong-sign']])('%s is %s where 37.5%% is asked for', (raw, grade) => {
    expect(gradeNumber(raw, { answer: 37.5, tolerance: 0, percent: true })).toBe(grade);
  });
});

describe('findMistake', () => {
  it.each([
    // The nearest one, not the first one that is close enough.
    ['0.0638', 4.08, 0.1, [0.1275, 0.0638], 0.0638], ['0.064', 4.08, 0.1, [0.1275, 0.0638], 0.0638], ['0.13', 4.08, 0.1, [0.1275, 0.0638], 0.1275],
    ['0.0078', 7, 0, [0.0078], 0.0078], ['0', 7, 0.01, [0.0078], null], ['0.01', 7, 0.01, [0.0078], null],
    ['4/3', 0.75, 0, [4 / 3], 4 / 3], ['1.33', 0.75, 0, [4 / 3], 4 / 3], ['1.3', 0.75, 0, [4 / 3], 4 / 3], ['1.34', 0.75, 0, [4 / 3], null], ['0.76', 0.75, 0, [4 / 3], null], ['0', 5, 0, [0], 0],
    ['53', 36.87, 0.01, [53.13], null], ['53.1', 36.87, 0.01, [53.13], 53.13], ['10', 9.8, 0.01, [10.4], null],
    // Read with its percent sign, like everything else.
    ['75%', 4, 0, [0.75], 0.75], ['0.75%', 4, 0, [0.75], null],
    ['hello', 5, 0, [0], null],
  ])('%s for %d (within %d) among %j is %s', (raw, answer, tolerance, known, found) => {
    expect(findMistake(raw, { answer, tolerance }, known)).toBe(found);
  });
});
