/** Byte-pair encoding, on words that are short enough to do by hand. */

export interface Word {
  tokens: string[];
  /** How often the word comes up in the text. */
  times: number;
}

export interface Pair {
  a: string;
  b: string;
  /** How often `a` has `b` right behind it, with every word counted as often as it comes up. */
  times: number;
}

export type Merge = Pair;

export const spell = (words: Record<string, number>): Word[] => Object.entries(words).map(([word, times]) => ({ tokens: [...word], times }));

/** How often the pair is in one word. */
export const timesIn = (tokens: readonly string[], { a, b }: Pick<Pair, 'a' | 'b'>): number =>
  tokens.filter((token, i) => token === a && tokens[i + 1] === b).length;

/** Every pair of neighbors, in the order you meet them. */
export function countPairs(words: readonly Word[]): Pair[] {
  const pairs: Pair[] = [];
  for (const { tokens, times } of words) {
    for (let i = 1; i < tokens.length; i++) {
      const [a, b] = [tokens[i - 1], tokens[i]];
      const met = pairs.find((pair) => pair.a === a && pair.b === b);
      if (met) met.times += times;
      else pairs.push({ a, b, times });
    }
  }
  return pairs;
}

/** Most frequent first. When two are level, the one you meet first wins, as it does with Python's max. */
export const ranked = (pairs: readonly Pair[]): Pair[] => [...pairs].sort((x, y) => y.times - x.times);

/** Every `a` that has a `b` right behind it becomes one token. */
export function glue(tokens: readonly string[], { a, b }: Pick<Pair, 'a' | 'b'>): string[] {
  const glued: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const both = tokens[i] === a && tokens[i + 1] === b;
    glued.push(both ? a + b : tokens[i]);
    if (both) i++;
  }
  return glued;
}

export const glueAll = (words: readonly Word[], pair: Pick<Pair, 'a' | 'b'>): Word[] => words.map(({ tokens, times }) => ({ tokens: glue(tokens, pair), times }));

/** Glues the most frequent pair, counts again, and goes on until there are no neighbors left or it has done `most`. */
export function train(words: readonly Word[], most = Infinity): Merge[] {
  const merges: Merge[] = [];
  let now = words;
  while (merges.length < most) {
    const [winner] = ranked(countPairs(now));
    if (!winner) break;
    merges.push(winner);
    now = glueAll(now, winner);
  }
  return merges;
}

/** What is left of a word after each of the merges, which it goes through once, in order. */
export function replay(word: string, merges: readonly Merge[]): string[][] {
  let tokens = [...word];
  return merges.map((merge) => (tokens = glue(tokens, merge)));
}
