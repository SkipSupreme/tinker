import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { seededRng } from '../../lib/m18/engine/rng';
import { VOCAB, encode } from '../../lib/m18/text';
import { pick } from '../demos/chance';
import { COUNTS } from './letter-pairs';
import { after, percent, temper } from './letters';

const total = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

it('writes percentages without needless zeros', () => {
  expect([0, 1, 0.995, 0.34, 0.1, 0.088, 0.05, 0.0048, 0.0000001].map(percent)).toEqual(['0%', '100%', '100%', '34%', '10%', '8.8%', '5%', '0.48%', '0%']);
});

it('squares the chances at a temperature of a half, and keeps their order at any', () => {
  temper([0.5, 0.25, 0.25], 0.5).forEach((p, i) => expect(p).toBeCloseTo([2 / 3, 1 / 6, 1 / 6][i], 12));
  temper([0.5, 0.3, 0.15, 0.05], 1, 2).forEach((p, i) => expect(p).toBeCloseTo([0.625, 0.375, 0, 0][i], 12));
  for (const temperature of [0.1, 1, 3]) {
    const p = temper(after(0), temperature);
    expect(total(p)).toBeCloseTo(1, 12);
    expect(p.indexOf(Math.max(...p))).toBe(after(0).indexOf(Math.max(...after(0))));
  }
});

it('reads better and scores worse when it is cooler', () => {
  const text = readFileSync('public/m18/tinyshakespeare.txt', 'utf8');
  const cut = Math.floor(0.9 * text.length);
  const wordsIn = (s: string) => s.match(/[A-Za-z']{3,}/g)!.map((word) => word.toLowerCase());
  const known = new Set(wordsIn(text.slice(0, cut)));
  const hidden = encode(text.slice(cut));

  // What the lesson says about 0.5, 1 and 2. The table is the one with a 1 added to every box, so nothing is impossible.
  for (const [temperature, words, loss] of [[0.5, 0.35, 2.89], [1, 0.09, 2.48], [2, 0.04, 2.71]]) {
    const smooth = COUNTS.map((row) => temper(row.map((n) => n + 1), temperature));
    const surprise = hidden.slice(1).map((id, i) => -Math.log(smooth[hidden[i]][id]));
    expect(total(surprise) / surprise.length).toBeCloseTo(loss, 2);

    const rows = COUNTS.map((_, id) => temper(after(id), temperature));
    const dice = seededRng('words');
    let id = 0;
    const written = Array.from({ length: 60_000 }, () => VOCAB[(id = pick(rows[id], dice()))]).join('');
    const real = wordsIn(written).filter((word) => known.has(word)).length / wordsIn(written).length;
    expect(real, `real words at ${temperature}`).toBeGreaterThan(words - 0.03);
    expect(real, `real words at ${temperature}`).toBeLessThan(words + 0.03);
  }
});

it('writes words as long as the ones in the plays, and now and then a far longer one', () => {
  const text = readFileSync('public/m18/tinyshakespeare.txt', 'utf8');
  const wordsIn = (s: string) => s.match(/[A-Za-z]+/g)!;
  const lengthOf = (words: string[]) => total(words.map((word) => word.length)) / words.length;
  const longest = (words: string[]) => words.reduce((a, b) => (b.length > a.length ? b : a));

  // What you get in the first lesson if you go on pressing the button for 200 more letters.
  const rows = COUNTS.map((_, id) => after(id));
  const dice = seededRng('tinker');
  let id = VOCAB.indexOf('\n');
  const written = wordsIn(Array.from({ length: 200_000 }, () => VOCAB[(id = pick(rows[id], dice()))]).join(''));
  const real = wordsIn(text.slice(0, Math.floor(0.9 * text.length)));

  expect(lengthOf(written)).toBeCloseTo(4.1, 1);
  expect(lengthOf(real)).toBeCloseTo(4.1, 1);
  expect(longest(written)).toBe('thatucatigiceadwouraurigoriasetchur');
  expect(longest(real)).toHaveLength(15);
});
