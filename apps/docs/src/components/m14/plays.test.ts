import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { seededRng } from '../../lib/m18/engine/rng';
import { COUNTING, VOCAB, encode } from '../../lib/m18/text';
import { pick } from '../demos/chance';
import { FILLED, LOSS, indexPlays, whatFollows } from './plays';

const text = readFileSync('public/m18/tinyshakespeare.txt', 'utf8');
const plays = indexPlays(text);
const counted = text.slice(0, plays.ids.length);
const hidden = encode(text.slice(plays.ids.length));

it('finds what a search through the text finds', () => {
  for (const context of ['', 'q', 'th', 'que', ' king', 'zeb', 'Canst thou']) {
    const found = Array<number>(65).fill(0);
    for (let at = counted.indexOf(context); at >= 0 && context; at = counted.indexOf(context, at + 1)) {
      if (at + context.length < counted.length) found[encode(counted[at + context.length])[0]]++;
    }
    if (context) expect(whatFollows(plays, encode(context)), context).toEqual(found);
  }
  expect(whatFollows(plays, encode('zeb')).some(Boolean)).toBe(false);
});

/** Up to seven letters fit in one exact number. */
const code = (ids: ArrayLike<number>, from: number, length: number): number => {
  let n = 0;
  for (let i = from; i < from + length; i++) n = 65 * n + ids[i];
  return n;
};
const count = (ids: ArrayLike<number>, length: number, upTo: number): Map<number, number> => {
  const counts = new Map<number, number>();
  for (let i = 0; i + length <= upTo; i++) {
    const key = code(ids, i, length);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
};

it('has its best loss at four letters back', () => {
  const { ids } = plays;
  const losses = [3, 4, 5].map((back) => {
    const rows = count(ids, back, ids.length - 1);
    const boxes = count(ids, back + 1, ids.length);
    expect(boxes.size).toBe(FILLED[back]);
    let sum = 0;
    for (let i = back; i < hidden.length; i++) {
      sum -= Math.log(((boxes.get(code(hidden, i - back, back + 1)) ?? 0) + 0.03) / ((rows.get(code(hidden, i - back, back)) ?? 0) + 65 * 0.03));
    }
    const loss = sum / (hidden.length - back);
    expect(loss).toBeCloseTo(LOSS[back], 2);
    return loss;
  });
  expect(Math.min(...losses)).toBe(losses[1]);
  expect(LOSS.slice(0, 4)).toEqual(COUNTING.map((loss) => Math.round(100 * loss) / 100));
});

it('writes words that mostly exist when it looks three or four letters back', () => {
  const wordsIn = (s: string) => s.match(/[A-Za-z]{3,}/g)!;
  const known = new Set(wordsIn(counted));
  for (const back of [3, 4]) {
    const dice = seededRng('words');
    const ids = Array.from(plays.ids.slice(0, back));
    while (ids.length < 6000) {
      const counts = whatFollows(plays, ids.slice(-back));
      const all = counts.reduce((a, b) => a + b, 0);
      ids.push(pick(counts.map((n) => n / all), dice()));
    }
    const words = wordsIn(ids.map((id) => VOCAB[id]).join(''));
    expect(words.filter((word) => known.has(word)).length / words.length, `${back} letters back`).toBeGreaterThan(0.55);
  }
});
