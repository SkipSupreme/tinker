import { describe, expect, it } from 'vitest';
import { findMistake, flipSign, gradeNumber, readNumber, resultOf } from './answer';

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
    // The way Python writes a power, and the way a careful person does.
    ['4.08*10**-3', 0.00408], ['4.08×10^(-3)', 0.00408], ['10**-3', 0.001], ['10^(-3)', 0.001], ['5 × 10 ** 3', 5000], ['1e+3', 1000],
    ['124M', 124e6], ['124 million', 124e6], ['124.3 million', 124.3e6], ['1.5k', 1500], ['12K', 12000], ['175 billion', 175e9], ['175B', 175e9], ['3 thousand', 3000], ['-2 Million', -2e6],
    // Whatever comes before the = is the question.
    ['= 3', 3], ['≈ 0.08', 0.08], ['~0.08', 0.08], ['x≈3', 3], ['σ = 0.004', 0.004], ['d_k = 64', 64], ["f'(1) = 2", 2], ['P(A) = 1/2', 0.5], ['6 · 4 = 24', 24],
    ['16×', 16], ['3 times', 3], ['3 ÷ 4', 0.75], ['2⋅π', 2 * Math.PI], ['0.75.', 0.75], ['3/4.', 0.75],
    ["1'024", 1024], ['1’024', 1024], ['1_024', 1024], ['7.077.888', 7077888], ['3.456,5', 3456.5],
  ])('reads %s', (raw, value) => {
    expect(readNumber(raw)?.value).toBeCloseTo(value, 12);
  });

  it.each([['0.001', 3], ['1e-3', 3], ['1.5×10^-2', 3], ['2e3', 0], ['1.5k', 0], ['0.0015k', 1], ['10^0.5', null], ['7', 0], ['3/4', null], ['75%', 2], ['37.5%', 3], ['3/4%', null]])('knows how many decimals %s has', (raw, decimals) => {
    expect(readNumber(raw)?.decimals).toBe(decimals);
  });

  it.each([
    '', 'abc', '3/', '/4', '1.2.3', '--2', '2 + 3 × 4', '2+3', '3*4', '3 - 1', '2^3', '12 bits', '3/0', 'sqrt', '(3', '2 04', '2 0488', '1,000 000',
    // Not finished.
    'e^', 'e^(2', 'e^x', '3*', '3·', '*π', '()', '(1/2', '1/2)', '10^', '5×10^', '5*10', '10^2 × 10^1', '1 1/2/3', 'x =', '=', '~', 'x ≠ 3',
    // A small m or b could be anything.
    '5m', '3b', '256 MB', '3kg', '2x',
    '('.repeat(3999), `${'('.repeat(1999)}1${')'.repeat(1999)}`, '1'.repeat(65),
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
    ['0.012', 0.01, 0.001, 'close'], ['-4', 4, 0, 'wrong-sign'], ['4/3', 0.75, 0, 'upside-down'], ['1.33', 0.75, 0, 'upside-down'], ['75', 0.75, 0, 'as-percent'], ['98', 0.982, 0.005, 'as-percent'],
    ['500', 5, 0, 'wrong'],
    // An exact answer has no neighbors.
    ['4.01', 4, 0, 'close'], ['0.99', 1, 0, 'close'], ['4.00', 4, 0, 'right'], ['3', 4, 0, 'wrong'],
    // Half the world writes 1.835 as 1,835, and an iPhone there has no other key. The rest of the reply has to know that too.
    ['-2,079', 2.079, 0.01, 'wrong-sign'], ['0,7', 0.693147, 0.0001, 'close'], ['1,8', 1.83541, 0.0001, 'rounded'], ['1.835', 1835, 0, 'right'], ['1.000', 1, 0, 'right'],
    ['1,835', 1.835, 0.005, 'right'], ['1,835', 1835, 0, 'right'], ['1,835', 2, 0.01, 'wrong'], ['1,000', 1, 0, 'wrong'], ['1,500e1', 15, 0, 'right'], ['1,500e1', 15000, 0, 'right'],
    // Three quarters of π, whichever way they mean the slash.
    ['3/4π', 2.35619, 0.001, 'right'], ['3/4*π', 2.35619, 0.001, 'right'], ['3π/4', 2.35619, 0.001, 'right'], ['1/2π', 0.159155, 0.001, 'right'], ['3/(4π)', 2.35619, 0.001, 'wrong'],
    // Exactly at the edge still counts, whatever the floating point says.
    ['3.1', 3, 0.1, 'right'], ['2.9', 3, 0.1, 'right'], ['1.84', 1.835, 0.005, 'right'], ['1.83', 1.835, 0.005, 'right'], ['0.374', 0.3755, 0.0001, 'close'],
    // Counting one too many is not a rounding mistake.
    ['255', 256, 0, 'wrong'], ['2', 1, 0, 'wrong'], ['-1', 1, 0, 'wrong-sign'], ['2100', 2048, 20, 'close'], ['255.4', 256, 0, 'close'],
    // A percent sign divides by 100, whatever the answer is.
    ['0.75%', 0.75, 0, 'wrong'], ['3%', 3, 0, 'wrong'], ['625%', 625, 0, 'wrong'], ['300%', 3, 0, 'right'],
    ['9', 4, 0, 'wrong'], ['1', -1, 0, 'wrong-sign'], ['hello', 4, 0, 'unreadable'], ['4 bits', 4, 0, 'has-words'], ['256 MB', 256, 0, 'has-words'], ['45°', 0.785, 0.001, 'has-words'], ['2x', 2, 0, 'has-words'], ['4 4', 4, 0, 'unreadable'], ['0', 0, 0, 'right'], ['0.01', 0.0067, 0.0001, 'wrong'],
  ])('%s for %d (within %d) is %s', (raw, answer, tolerance, grade) => {
    expect(gradeNumber(raw, { answer, tolerance })).toBe(grade);
  });

  it('does not take a listed mistake for a rounding of the answer', () => {
    const decay = { answer: 0.9999, tolerance: 0, mistakes: [1] };
    expect(['1', '1.0', '1.00', '1.000'].map((raw) => gradeNumber(raw, decay))).toEqual(['close', 'close', 'close', 'close']);
    expect(gradeNumber('0.9999', decay)).toBe('right');
    expect(gradeNumber('3.00', { answer: 2.9957, tolerance: 0, mistakes: [1] })).toBe('right');
  });

  it.each([['37.5', 'right'], ['37.5%', 'right'], ['75/2', 'right'], ['0.375', 'shifted'], ['3750%', 'shifted'], ['0.375%', 'shifted'], ['-37.5%', 'wrong-sign']])('%s is %s where 37.5%% is asked for', (raw, grade) => {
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
    // With a decimal comma it is the same mistake.
    ['4,328', 2.079, 0.01, [4.328], 4.328], ['2,773', 0.693, 0.001, [2.773], 2.773], ['4,328', 2.079, 0.01, [4328, 4.328], 4328],
  ])('%s for %d (within %d) among %j is %s', (raw, answer, tolerance, known, found) => {
    expect(findMistake(raw, { answer, tolerance }, known)).toBe(found);
  });
});

describe('a box that calculates', () => {
  const target = (answer: number, tolerance = 0.005) => ({ answer, tolerance, calculator: true });
  it.each([
    ['ln(65)', 4.174],
    ['-ln(1/65)', 4.174],
    ['-ln 0.13 - ln 0.05', 5.036],
    ['-(ln(0.13) + ln(0.05) + ln(0.5) + ln(0.2)) / 4', 1.835],
    ['99/(99 + 999)', 0.0902],
    ['e^2 / (e^2 + e + 1)', 0.665],
    ['exp(2)/(exp(2)+exp(1)+exp(0))', 0.665],
    ['2^3 * 0.693', 5.544],
    ['1.1**10', 2.594],
    ['0.7^20 * 1000', 0.798],
    ['tanh(0.5 + 0.2 × 0.1)', 0.4777],
    ['5 cos(π/6)', 4.330],
    ['5 * √3 / 2 + 0', 4.330],
    ['0.02 * 24^(-1/2)', 0.00408],
    ['log₂(6)', 2.585],
    ['1.5/ln 2', 2.164],
    ['3(4 + 5)', 27],
    ['50% * 3', 1.5],
    ['0,13 * 0,16 * 10', 0.208],
    // As on paper and in Python.
    ['-2^2', -4],
    ['2^-1 + 0', 0.5],
    ['2^3^2 + 0', 512],
    ['1/2*3', 1.5],
    ['8 - 3 - 2', 3],
    ['ln 3^2', 2.197],
    ['1e-3 * 2', 0.002],
  ])('%s is %f', (typed, value) => {
    expect(resultOf(typed, target(value))).toBeCloseTo(value, 3);
    expect(gradeNumber(typed, target(value))).toBe('right');
  });

  it('takes log for either of the two things people mean by it', () => {
    expect(gradeNumber('log(300)', target(2.477))).toBe('right');
    expect(gradeNumber('log(300)', target(5.704))).toBe('right');
    expect(resultOf('log(300)', target(2.477))).toBeCloseTo(2.477, 3);
    // When neither is right, the one from the lessons and from Python.
    expect(resultOf('log(300)', target(1))).toBeCloseTo(5.704, 3);
  });

  it.each(['ln(', 'ln()', '2 +', '* 3', '(2 + 3', '2 + 3)', 'ln(-1)', '1/0 + 1', 'sin', '3 bits', '2x', '1 2 + 3', 'x + 2'])('does not make anything of %s', (typed) => {
    expect(resultOf(typed, target(1))).toBeNull();
    expect(['unreadable', 'has-words']).toContain(gradeNumber(typed, target(1)));
  });

  it('has a reply for a mistake that somebody made on the way to the number', () => {
    expect(findMistake('ln(0.13)', { ...target(2.04), mistakes: [-2.04] })).toBe(-2.04);
  });

  it('says nothing about a result when a number was typed', () => {
    expect(resultOf('3/4', target(0.75))).toBeNull();
  });

  it('is only where the question has one', () => {
    for (const typed of ['2 + 3 × 4', '2^3', 'ln(e)', '14 - 0']) expect(gradeNumber(typed, { answer: 14, tolerance: 0 })).toBe('calculation');
  });
});

describe('the decimal point', () => {
  it.each([
    [0.42, '4.2'],
    [0.42, '0.042'],
    [12, '1.2'],
    [1500, '15000'],
    [0.0281, '0.28'],
  ])('is in the wrong place when %f is typed as %s', (answer, typed) => {
    expect(gradeNumber(typed, { answer, tolerance: 0 })).toBe('shifted');
  });
  it.each([
    // A different number, and not a slip.
    [3, '30'],
    [1, '10'],
    [100, '1000'],
    [0.42, '-4.2'],
    [0.42, '4.9'],
  ])('is fine, and %f is no %s', (answer, typed) => {
    expect(gradeNumber(typed, { answer, tolerance: 0 })).toBe('wrong');
  });
  it('is not what is wrong with a percentage', () => {
    expect(gradeNumber('42', { answer: 0.42, tolerance: 0 })).toBe('as-percent');
  });
});

describe('flipSign', () => {
  it.each([['3', '-3'], ['-3', '3'], ['−3', '3'], ['–3', '3'], ['+3', '-3'], ['', '-'], ['-', ''], ['x = 3', 'x = -3'], ['x = -3', 'x = 3'], ['1/2', '-1/2'], ['5×10^-3', '-5×10^-3']])('turns %j into %j', (raw, flipped) => {
    expect(flipSign(raw)).toBe(flipped);
  });
});
