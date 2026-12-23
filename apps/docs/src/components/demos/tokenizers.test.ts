import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { characters, loadGpt2, loadWords, wordsIn } from './tokenizers';

const plays = readFileSync(new URL('../../../public/m18/tinyshakespeare.txt', import.meta.url), 'utf8');
const trainedOn = plays.slice(0, Math.floor(0.9 * plays.length));
const rest = plays.slice(trainedOn.length);
const [gpt2, words] = [await loadGpt2(), await loadWords()];
const ids = (text: string) => gpt2.cut(text).map(({ id }) => id);
const shown = (text: string) => gpt2.cut(text).map((token) => token.shown);

describe("GPT-2's pieces", () => {
  // The numbers are from OpenAI's tiktoken 0.14.
  it.each<[string, number[]]>([
    ["How many r's are in strawberry?", [2437, 867, 374, 338, 389, 287, 41236, 30]],
    ['strawberry strawberry', [301, 1831, 8396, 41236]],
    ['the The THE\tthe', [1169, 383, 3336, 197, 1169]],
    ['1234 + 12345 = 13579', [1065, 2682, 1343, 17031, 2231, 796, 1511, 41734]],
    ['안녕하세요', [168, 243, 230, 167, 227, 243, 47991, 246, 168, 226, 116, 168, 248, 242]],
    ['Привет, мир', [140, 253, 21169, 18849, 38857, 16843, 20375, 11, 12466, 120, 18849, 21169]],
    ['🍓 naïve café', [8582, 235, 241, 41492, 40304]],
    ['a\n\n  b ', [64, 628, 220, 275, 220]],
    ['  \n \n', [220, 220, 198, 220, 198]],
    ["don't DON'T we'll I'VE", [9099, 470, 23917, 6, 51, 356, 1183, 314, 6, 6089]],
    ['if x:\n    return y\n', [361, 2124, 25, 198, 220, 220, 220, 1441, 331, 198]],
    ['…“quotes”', [1399, 447, 250, 421, 6421, 447, 251]],
    ['\u00a0nbsp\u3000wide', [1849, 77, 24145, 5099, 222, 4421]],
    ['aaaaaaaaaaaaaaaaaaaaaaa', [24794, 24794, 24794, 24794, 24794, 46071]],
    ['\ufeffbom', [171, 119, 123, 65, 296]],
  ])('cuts %j the way OpenAI does', (text, expected) => {
    expect(ids(text)).toEqual(expected);
  });

  it('knows 50,257 of them, and cuts the last tenth of the plays into as many as nanoGPT does', () => {
    expect(gpt2.size).toBe(50_257);
    // From the readme beside its copy of the plays.
    expect(ids(rest)).toHaveLength(36_059);
  });

  it('writes what can be read, and bytes where it cannot', () => {
    expect(shown('a strawberry\n')).toEqual(['a', '␣strawberry', '↵']);
    expect(gpt2.cut('🍓').map(({ shown, isBytes }) => [shown, isBytes])).toEqual([['F0 9F', true], ['8D', true], ['93', true]]);
    // A joiner is a whole character, but there is nothing to see.
    expect(shown('\u200d')).toEqual(['E2 80', '8D']);
  });
});

describe('the other two', () => {
  it("numbers the capstone's 65 characters, and has none for the rest", () => {
    expect(characters.size).toBe(65);
    expect(characters.cut('Hi é\n').map(({ id }) => id)).toEqual([20, 47, 1, null, 0]);
  });

  it('knows every word of the text the capstone trains on', () => {
    const counts = new Map<string, number>();
    for (const word of wordsIn(trainedOn)) counts.set(word, (counts.get(word) ?? 0) + 1);
    expect(words.size).toBe(counts.size);
    expect(words.size).toBe(13_906);
    expect([...counts.keys()].every((word) => words.cut(word)[0].id !== null)).toBe(true);
    expect(counts.get('strawberries')).toBe(2);
    expect(counts.has('strawberry')).toBe(false);
    expect([...counts.values()].filter((n) => n === 1)).toHaveLength(6848);
  });

  it('meets one unknown word in fifteen as soon as it reads on', () => {
    const read = wordsIn(rest).filter((word) => /[a-z]/i.test(word));
    const unknown = read.filter((word) => words.cut(word)[0].id === null);
    expect(read.length / unknown.length).toBeCloseTo(14.6, 1);
  });

  it('leaves the spaces out of a line of words', () => {
    expect(words.cut("I know't, 3 times").map(({ shown }) => shown)).toEqual(['I', "know't", ',', '3', 'times']);
  });
});
