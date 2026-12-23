import { expect, it } from 'vitest';
import { mergeText } from './merge-text';

const text = (...lines: string[]) => lines.join('\n');

it.each([
  ['only mine changed', 'a', 'a!', 'a', 'a!'],
  ['only theirs changed', 'a', 'a', 'a?', 'a?'],
  ['both made the same change', 'a', 'b', 'b', 'b'],
  ['changes in different places', text('a', 'b', 'c'), text('A', 'b', 'c'), text('a', 'b', 'C'), text('A', 'b', 'C')],
  ['the other way round', text('a', 'b', 'c'), text('a', 'b', 'C'), text('A', 'b', 'c'), text('A', 'b', 'C')],
  ['both added a line at the end', 'a', text('a', 'mine'), text('a', 'theirs'), text('a', 'theirs', 'mine')],
  ['both began an empty note', '', 'mine', 'theirs', text('theirs', 'mine')],
  ['both changed the same line', text('a', 'b', 'c'), text('a', 'mine', 'c'), text('a', 'theirs', 'c'), text('a', 'theirs', 'mine', 'c')],
  ['one deleted what the other changed', text('a', 'b', 'c'), text('a', 'c'), text('a', 'B', 'c'), text('a', 'B', 'c')],
  ['one deleted everything and the other added a line', text('a', 'b'), '', text('a', 'b', 'c'), text('', 'c')],
])('%s', (_name, base, mine, theirs, merged) => {
  expect(mergeText(base, mine, theirs)).toBe(merged);
});

it('never loses a line that somebody wrote', () => {
  const words = ['a', 'b', 'c', 'd'];
  let seed = 3;
  const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const edit = (lines: string[], who: string) => lines.flatMap((l, i) => [[l], [`${who}${i}`], [], [l, `${who}+${i}`]][roll(4)]);
  for (let i = 0; i < 500; i++) {
    const [mine, theirs] = [edit(words, 'm'), edit(words, 't')];
    const merged = mergeText(text(...words), text(...mine), text(...theirs)).split('\n');
    for (const line of [...mine, ...theirs].filter((l) => !words.includes(l))) expect(merged).toContain(line);
  }
});
