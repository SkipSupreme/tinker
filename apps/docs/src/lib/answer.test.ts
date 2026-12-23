import { describe, expect, it } from 'vitest';
import { gradeNumber, readNumber } from './answer';

describe('readNumber', () => {
  it.each([
    ['3', 3], ['-2', -2], ['−2', -2], ['+4', 4], ['0.75', 0.75], ['.75', 0.75], ['0,75', 0.75], ['12,5', 12.5], ['1,00', 1], ['5.', 5],
    ['1,000', 1000], ['1,234,567', 1234567], ['1,234.5', 1234.5], ['3/4', 0.75], ['-3/4', -0.75], ['3 / 4', 0.75], ['3/-4', -0.75],
    ['1 1/2', 1.5], ['-1 1/2', -1.5], ['½', 0.5], ['1½', 1.5], ['1e-3', 0.001], ['2E3', 2000], ['5×10^-3', 0.005], ['5x10^-3', 0.005], ['5 * 10^3', 5000],
    ['10^-3', 0.001], ['10⁻³', 0.001], ['5×10⁻³', 0.005], ['π', Math.PI], ['pi/2', Math.PI / 2], ['3π/4', (3 * Math.PI) / 4], ['2 pi', 2 * Math.PI],
    ['√2', Math.SQRT2], ['sqrt(2)', Math.SQRT2], ['√3/2', Math.sqrt(3) / 2], ['2√3', 2 * Math.sqrt(3)], ['e', Math.E], ['1/e', 1 / Math.E],
    ['x = 3', 3], ['x=-3', -3], ['  7  ', 7], ['45°', 45], ['(3)/(4)', 0.75], ['1/√2', Math.SQRT1_2],
  ])('reads %s', (raw, value) => {
    expect(readNumber(raw)?.value).toBeCloseTo(value, 12);
  });

  it('keeps track of a percent sign', () => {
    expect(readNumber('75%')).toMatchObject({ value: 75, percent: true });
  });

  it.each(['', 'abc', '3/', '/4', '1.2.3', '--2', '2 + 3 × 4', '2+3', '3*4', '3 - 1', '2^3', '12 bits', '3/0', 'sqrt', '(3'])('does not read %s', (raw) => {
    expect(readNumber(raw)).toBeNull();
  });
});

describe('gradeNumber', () => {
  it.each([
    ['3/4', 0.75, 0.01, 'right'], ['75%', 0.75, 0.01, 'right'], ['75%', 75, 0.5, 'right'], ['1,000', 1000, 0, 'right'], ['6/2', 3, 0, 'right'],
    ['1/3', 0.3333, 0.001, 'right'], ['pi/2', 1.5708, 0.001, 'right'],
    ['0.693', 0.693147, 0.0001, 'right'], ['0.69', 0.693147, 0.0001, 'rounded'], ['0.7', 0.693147, 0.0001, 'wrong'],
    ['0.012', 0.01, 0.001, 'close'], ['-4', 4, 0.01, 'wrong-sign'], ['4/3', 0.75, 0.01, 'upside-down'], ['75', 0.75, 0.01, 'as-percent'],
    ['9', 4, 0.01, 'wrong'], ['1', -1, 0, 'wrong-sign'], ['hello', 4, 0.01, 'unreadable'], ['0', 0, 0, 'right'], ['0.01', 0.0067, 0.0001, 'wrong'],
  ])('%s for %d (within %d) is %s', (raw, answer, tolerance, grade) => {
    expect(gradeNumber(raw, answer, tolerance)).toBe(grade);
  });
});
