import { describe, expect, it } from 'vitest';
import { countPairs, glue, glueAll, ranked, replay, spell, timesIn, train } from './bpe';

const written = (merges: { a: string; b: string; times: number }[]) => merges.map(({ a, b, times }) => `${a}+${b} ${times}`);

/** The five words the widget starts with, from the Hugging Face course. */
const five = spell({ hug: 10, pug: 5, pun: 12, bun: 4, hugs: 5 });
/** The five the learner does alone. */
const mine = spell({ the: 8, then: 3, that: 5, hat: 4, hen: 2 });

describe('byte-pair encoding', () => {
  it('counts a pair once for every time its word comes up', () => {
    expect(written(ranked(countPairs(five)))).toEqual(['u+g 20', 'p+u 17', 'u+n 16', 'h+u 15', 'g+s 5', 'b+u 4']);
  });

  it('counts again after every merge', () => {
    expect(written(ranked(countPairs(glueAll(five, { a: 'u', b: 'g' }))))).toEqual(['u+n 16', 'h+ug 15', 'p+u 12', 'p+ug 5', 'ug+s 5', 'b+u 4']);
  });

  // Worked out on paper, with the counts of every round.
  it('makes the seven merges that you get by hand', () => {
    expect(written(train(five))).toEqual(['u+g 20', 'u+n 16', 'h+ug 15', 'p+un 12', 'p+ug 5', 'hug+s 5', 'b+un 4']);
  });

  it('gives the learner five rounds that each have one winner', () => {
    expect(written(train(mine, 5))).toEqual(['t+h 16', 'th+e 11', 'a+t 9', 'th+at 5', 'h+at 4']);
    let words = mine;
    for (const merge of train(mine, 5)) {
      const [first, second] = ranked(countPairs(words));
      expect(first.times).toBeGreaterThan(second.times);
      words = glueAll(words, merge);
    }
    // The trap: whoever goes on with the first count takes h+e next.
    expect(written(ranked(countPairs(mine))).slice(0, 2)).toEqual(['t+h 16', 'h+e 13']);
    expect(countPairs(glueAll(mine, { a: 't', b: 'h' })).find(({ a, b }) => a === 'h' && b === 'e')!.times).toBe(2);
  });

  it('glues from the left and never uses a letter twice', () => {
    expect(glue([...'aaaaa'], { a: 'a', b: 'a' })).toEqual(['aa', 'aa', 'a']);
    expect(timesIn([...'banana'], { a: 'a', b: 'n' })).toBe(2);
  });

  it('cuts a new word by going down the list once', () => {
    const merges = train(five);
    const cut = (word: string) => replay(word, merges).at(-1);
    expect(replay('hugs', merges.slice(0, 2)).at(-1)).toEqual(['h', 'ug', 's']);
    expect(cut('hugs')).toEqual(['hugs']);
    expect(cut('bugs')).toEqual(['b', 'ug', 's']);
    expect(cut('pugs')).toEqual(['pug', 's']);
    expect(cut('shun')).toEqual(['s', 'h', 'un']);
    expect(cut('mug')).toEqual(['m', 'ug']);
    expect(cut('')).toEqual([]);
  });
});
