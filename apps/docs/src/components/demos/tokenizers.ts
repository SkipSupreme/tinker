/**
 * Three ways to cut a text into tokens, none of them made up.
 *
 * play-words.txt has every word and mark in the nine tenths of the plays that the
 * capstone trains on, the most frequent first. gpt2-tokens.txt has the 50,000 pieces
 * that GPT-2 made by merging, in the order it made them. It comes from OpenAI's tiktoken
 * (MIT license), and like OpenAI's own file it writes every byte as one visible character.
 */
import { VOCAB } from '../../lib/m18/text';

export interface Token {
  /** What to write on it. */
  shown: string;
  /** Set when it's only part of a character, so that `shown` is its bytes in base 16. */
  isBytes?: boolean;
  /** Its number. Null when this tokenizer doesn't have one for it. */
  id: number | null;
}

export interface Tokenizer {
  /** How many tokens it knows. */
  size: number;
  cut(text: string): Token[];
}

const MARKS: Record<string, string> = { ' ': '␣', '\n': '↵', '\t': '⇥' };
const utf8 = new TextEncoder();
const strict = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const hex = (bytes: Iterable<number>): string => Array.from(bytes, (byte) => byte.toString(16).toUpperCase().padStart(2, '0')).join(' ');

function show(bytes: Uint8Array): Pick<Token, 'shown' | 'isBytes'> {
  try {
    const shown = strict.decode(bytes).replace(/[ \n\t]/g, (c) => MARKS[c]);
    // Some characters are there and have nothing to see, like the one that joins two emoji.
    if (/[\p{L}\p{N}\p{P}\p{S}]/u.test(shown)) return { shown };
  } catch {
    /* Part of a character. */
  }
  return { shown: hex(bytes), isBytes: true };
}

const whole = (text: string, id: number | undefined): Token => ({ ...show(utf8.encode(text)), id: id ?? null });
const numbered = (list: Iterable<string>): Map<string, number> => new Map(Array.from(list, (token, id) => [token, id]));

/** The capstone's own. */
const alphabet = numbered(VOCAB);
export const characters: Tokenizer = {
  size: alphabet.size,
  cut: (text) => Array.from(text, (c) => whole(c, alphabet.get(c))),
};

/** A run of letters is a word, along with any apostrophes and hyphens inside it. So is a run of digits. Any other mark stands alone. */
export const wordsIn = (text: string): string[] => text.match(/[\p{L}\p{M}]+(?:['-][\p{L}\p{M}]+)*|\p{N}+|\S/gu) ?? [];

export async function loadWords(): Promise<Tokenizer> {
  const { default: list } = await import('./play-words.txt?raw');
  const known = numbered(list.trim().split('\n'));
  return { size: known.size, cut: (text) => wordsIn(text).map((word) => whole(word, known.get(word))) };
}

/** The first 256 of GPT-2's tokens are the bytes. The ones you can see come first, as themselves. */
const canSee = (byte: number): boolean => (byte >= 33 && byte <= 126) || (byte >= 161 && byte <= 172) || byte >= 174;
const everyByte = Array.from({ length: 256 }, (_, byte) => byte);
const bytes = [...everyByte.filter(canSee), ...everyByte.filter((byte) => !canSee(byte))];
const seen = everyByte.filter(canSee).length;
const letters = bytes.map((byte, id) => String.fromCharCode(id < seen ? byte : 256 + id - seen));
const letterOf = new Map(bytes.map((byte, id) => [byte, letters[id]]));
const byteOf = new Map(bytes.map((byte, id) => [letters[id], byte]));

/** GPT-2 cuts here first and never merges across a cut. It keeps a space with the word after it. */
const CHUNKS = /'(?:[sdmt]|ll|ve|re)| ?\p{L}+| ?\p{N}+| ?[^\p{White_Space}\p{L}\p{N}]+|\p{White_Space}+(?!\P{White_Space})|\p{White_Space}+/gu;

export async function loadGpt2(): Promise<Tokenizer> {
  const { default: list } = await import('./gpt2-tokens.txt?raw');
  const ids = numbered([...letters, ...list.trim().split('\n')]);

  function merge(chunk: string): string[] {
    const parts = Array.from(utf8.encode(chunk), (byte) => letterOf.get(byte)!);
    for (;;) {
      // A lower number was merged earlier.
      let [first, at] = [Infinity, -1];
      for (let i = 1; i < parts.length; i++) {
        const id = ids.get(parts[i - 1] + parts[i]) ?? Infinity;
        if (id < first) [first, at] = [id, i - 1];
      }
      if (at < 0) return parts;
      parts.splice(at, 2, parts[at] + parts[at + 1]);
    }
  }

  return {
    // The last one marks where one text ends and the next begins, and can't be typed.
    size: ids.size + 1,
    cut: (text) =>
      (text.match(CHUNKS) ?? []).flatMap(merge).map((token) => ({
        ...show(Uint8Array.from(token, (letter) => byteOf.get(letter)!)),
        id: ids.get(token)!,
      })),
  };
}
