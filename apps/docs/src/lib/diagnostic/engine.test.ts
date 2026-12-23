import { describe, expect, it } from 'vitest';
import { createSession, nextItem, recordAnswer, result, type DiagnosticSession } from './engine';
import { ITEMS, type Level } from './items';

/** Takes the whole quiz, answering each question with `knows`. */
function take(knows: (level: Level, nthAtLevel: number) => boolean): DiagnosticSession {
  let s = createSession();
  for (let item = nextItem(s); item; item = nextItem(s)) {
    const nth = s.answered.filter((a) => a.level === item!.level).length;
    s = recordAnswer(s, item, knows(item.level, nth));
  }
  return s;
}
const upTo = (top: number) => take((level) => level <= top);

describe('the questions', () => {
  it('have exactly one right option each, and no two options alike', () => {
    for (const it of ITEMS) {
      expect(it.choices.filter((c) => c.correct), it.id).toHaveLength(1);
      expect(new Set(it.choices.map((c) => c.text)).size, it.id).toBe(it.choices.length);
    }
    expect(new Set(ITEMS.map((it) => it.id)).size).toBe(ITEMS.length);
  });

  it('leave three to ask at every level, for a tie-break', () => {
    for (let level = 1; level <= 6; level++) expect(ITEMS.filter((it) => it.level === level).length).toBeGreaterThanOrEqual(3);
  });
});

describe('where it sends people', () => {
  it.each([
    [0, 'm1-pre-algebra'],
    [1, 'm2-algebra'],
    [2, 'm3-trigonometry'],
    [3, 'm5-calculus'],
    [4, 'm6-multivariable'],
    [5, 'm8-probability'],
    [6, 'm9-information-theory'],
  ])('someone who knows levels up to %i starts at %s', (top, module) => {
    expect(result(upTo(top)).entryModule).toBe(module);
  });

  it('sends someone who knows calculus and probability, and no vectors, to vectors', () => {
    expect(result(take((level) => level !== 5)).entryModule).toBe('m6-multivariable');
  });

  it('does not credit a level after one lucky answer', () => {
    const s = take((level, nth) => level <= 3 || (level === 4 && nth === 0));
    expect(s.answered.filter((a) => a.level === 4)).toHaveLength(3);
    expect(result(s).entryModule).toBe('m5-calculus');
  });

  it('forgives one slip', () => {
    expect(result(take((level, nth) => level <= 4 && nth !== 1)).entryModule).toBe('m6-multivariable');
  });
});

describe('how long it takes', () => {
  /** Every way of answering, as [fewest questions, most questions]. */
  function lengths(s: DiagnosticSession): [number, number] {
    const item = nextItem(s);
    if (!item) return [s.answered.length, s.answered.length];
    const ways = [true, false].map((correct) => lengths(recordAnswer(s, item, correct)));
    return [Math.min(...ways.map((w) => w[0])), Math.max(...ways.map((w) => w[1]))];
  }
  it('is four to nine questions, which the intro promises', () => {
    expect(lengths(createSession())).toEqual([4, 9]);
  });
});

describe('the summary', () => {
  it('marks what they know, where they start and what is ahead', () => {
    expect(result(upTo(3)).strands.map((s) => s.status)).toEqual(['passed', 'passed', 'passed', 'start', 'ahead', 'ahead']);
    expect(result(upTo(6)).strands.every((s) => s.status === 'passed')).toBe(true);
  });
});
