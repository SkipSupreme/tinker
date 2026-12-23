import { describe, expect, it } from 'vitest';
import { renderInline } from '../inline-markup';
import { createSession, nextItem, recordAnswer, result, type DiagnosticSession } from './engine';
import { ITEMS, type Level } from './items';

/** Takes the whole quiz, answering each question with `knows`. */
function take(knows: (level: Level, nthAtLevel: number) => boolean): DiagnosticSession {
  let s = createSession(ITEMS);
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
      // Throws on a formula it can't draw, or can't say.
      for (const text of [it.prompt, ...it.choices.map((c) => c.text)]) expect(renderInline(text), it.id).not.toContain('$\\');
    }
    expect(new Set(ITEMS.map((it) => it.id)).size).toBe(ITEMS.length);
  });

  it('leave three to ask at every level, with a hard one for a tie', () => {
    for (let level = 1; level <= 7; level++) expect(ITEMS.filter((it) => it.level === level).length).toBeGreaterThanOrEqual(3);
    // The first two were split, so the third one has to be hard, at every level.
    const third = take((_, nth) => nth === 0).answered.filter((_, i) => i % 3 === 2);
    expect(third.map((a) => ITEMS.find((it) => it.id === a.itemId)!.difficulty)).toEqual(['hard', 'hard', 'hard']);
  });
});

describe('where it sends people', () => {
  it.each([
    [0, 'm1-pre-algebra'],
    [1, 'm2-algebra'],
    [2, 'm3-trigonometry'],
    [3, 'm4-precalc'],
    [4, 'm5-calculus'],
    [5, 'm6-multivariable'],
    [6, 'm8-probability'],
    [7, 'm9-information-theory'],
  ])('someone who knows levels up to %i starts at %s', (top, module) => {
    expect(result(upTo(top)).entryModule).toBe(module);
  });

  it('sends someone who knows calculus and probability, and no vectors, to vectors', () => {
    expect(result(take((level) => level !== 6)).entryModule).toBe('m6-multivariable');
  });

  it('does not credit a level after one lucky answer', () => {
    const s = take((level, nth) => level <= 4 || (level === 5 && nth === 0));
    expect(s.answered.filter((a) => a.level === 5)).toHaveLength(3);
    expect(result(s).entryModule).toBe('m5-calculus');
  });

  it('forgives one slip', () => {
    expect(result(take((level, nth) => level <= 5 && nth !== 1)).entryModule).toBe('m6-multivariable');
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
  it('is six to nine questions, which the intro promises', () => {
    expect(lengths(createSession(ITEMS))).toEqual([6, 9]);
  });
});

describe('the summary', () => {
  it('marks what they know, where they start and what is ahead', () => {
    expect(result(upTo(3)).strands.map((s) => s.status)).toEqual(['passed', 'passed', 'passed', 'start', 'ahead', 'ahead', 'ahead']);
    expect(result(upTo(7)).strands.every((s) => s.status === 'passed')).toBe(true);
  });
});
