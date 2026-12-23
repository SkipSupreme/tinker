/** The 65 characters in tiny Shakespeare, in the order the model numbers them. */
export const VOCAB = "\n !$&',-.3:;?ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** Characters the model has never seen are left out. */
export const encode = (text: string): number[] => [...text].map((c) => VOCAB.indexOf(c)).filter((id) => id >= 0);
export const decode = (ids: ArrayLike<number>): string => Array.from(ids, (id) => VOCAB[id]).join('');

/** What a person can read when one character stands alone. */
export const nameOf = (id: number): string => ({ '\n': '↵', ' ': '␣' })[VOCAB[id]] ?? VOCAB[id];

const MARKS: Record<string, string> = {
  '\n': 'a line break',
  ' ': 'a space',
  '!': 'an exclamation mark',
  $: 'a dollar sign',
  '&': 'an ampersand',
  "'": 'an apostrophe',
  ',': 'a comma',
  '-': 'a hyphen',
  '.': 'a period',
  ':': 'a colon',
  ';': 'a semicolon',
  '?': 'a question mark',
};
/** What to call a character in the middle of a sentence. */
export const spoken = (id: number): string => MARKS[VOCAB[id]] ?? `"${VOCAB[id]}"`;

/**
 * What counting alone scores on the last tenth of the text, in nats per
 * character. A table of how often each character follows the previous 0, 1, 2
 * or 3, filled from the other nine tenths, with whatever smoothing suits it
 * best. text.test.ts counts the first two again.
 */
export const COUNTING = [3.347, 2.482, 2.046, 1.779] as const;
