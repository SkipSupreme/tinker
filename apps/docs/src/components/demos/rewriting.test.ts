import { describe, expect, it } from 'vitest';
import { factorOut, merge, openings, say, sayLine, value, whatNext, writeLine, type Line, type Piece } from './rewriting';

const x = (k: number): Piece => ({ k, letter: 'x' });
const n = (k: number): Piece => ({ k });
const bracket = (k: number, first: Piece, second: Piece): Piece => ({ k, inside: [first, second] });

/** 3(2x + 5) - (x - 4), the first example, on its way down. */
const START: Line = [bracket(3, x(2), n(5)), bracket(-1, x(1), n(-4))];
const HALF: Line = [x(6), n(15), bracket(-1, x(1), n(-4))];
const OPEN: Line = [x(6), n(15), x(-1), n(4)];

describe('what to do next', () => {
  it('sends you into a bracket only when there is one', () => {
    expect(whatNext(HALF, 0)).toBe('inside');
    expect(whatNext(HALF, 1)).toBe('inside');
    expect(whatNext([x(6), n(-2), n(-4)], 0)).toBe('alone');
    expect(whatNext([x(2), x(-5), n(6)], 2)).toBe('alone');
  });

  it('asks for the partner when the line has one', () => {
    expect(whatNext(OPEN, 0)).toBe('partner');
    expect(whatNext([x(6), n(-2), n(-4)], 1)).toBe('partner');
    expect(whatNext(HALF, 2)).toBe('opening');
  });

  it('says what is left when nothing is picked', () => {
    expect(whatNext(START, null)).toBe('bracket');
    expect(whatNext([...OPEN, bracket(2, x(1), n(1))], null)).toBe('either');
    expect(whatNext(OPEN, null)).toBe('pair');
    expect(whatNext([x(5), n(19)], null)).toBe('done');
    expect(whatNext([bracket(6, x(1), n(-1))], null)).toBe('factored');
  });
});

describe('opening a bracket', () => {
  it('offers the right line next to the one that skips the second term', () => {
    const lines = openings(START[0], 1).map(writeLine);
    expect(lines.toSorted()).toEqual(['6x + 15', '6x + 5']);
    expect(openings(START[1], 1).map(writeLine).toSorted()).toEqual(['-x + 4', '-x - 4']);
  });

  it('swaps the two from line to line, so nobody learns where to tap', () => {
    const isRightFirst = (piece: Piece, turn: number) => value(openings(piece, turn)[0], 2) === value([piece], 2);
    expect([1, 2, 3, 4].map((turn) => isRightFirst(START[0], turn))).toEqual([false, true, false, true]);
    expect([1, 2, 3, 4].map((turn) => isRightFirst(START[1], turn))).toEqual([false, true, false, true]);
  });

  it('never makes the wrong one come to the right number', () => {
    for (const piece of START)
      for (let at = -5; at <= 5; at++) {
        const values = openings(piece, 1).map((line) => value(line, at));
        expect(values.filter((v) => v === value([piece], at))).toHaveLength(1);
      }
  });
});

it('merges two terms into the place of the first one', () => {
  expect(writeLine(merge(OPEN, 0, 2))).toBe('5x + 15 + 4');
  expect(writeLine(merge(OPEN, 3, 1))).toBe('6x + 19 - x');
  expect(value(merge(OPEN, 3, 1), 7)).toBe(value(START, 7));
});

it('takes out what every term has in it, or nothing', () => {
  expect(writeLine(factorOut([x(6), n(-6)])!)).toBe('6(x - 1)');
  expect(factorOut([x(5), n(19)])).toBeNull();
  expect(factorOut([bracket(6, x(1), n(-1))])).toBeNull();
});

it('reads a line out in words', () => {
  expect(sayLine(START)).toBe('3 times the bracket 2x plus 5, minus the bracket x minus 4');
  expect(sayLine([x(-1), n(-4)])).toBe('minus x minus 4');
  expect(sayLine(HALF)).toBe('6x plus 15, minus the bracket x minus 4');
  expect(say(n(-4))).toBe('minus 4');
  expect(say(x(1))).toBe('x');
});
