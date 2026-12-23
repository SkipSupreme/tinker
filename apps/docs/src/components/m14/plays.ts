import { VOCAB } from '../../lib/m18/text';
import { COUNTS, TIMES } from './letter-pairs';

/**
 * The nine tenths of the plays that everything in module 14 is counted from and trained
 * on, with the places where each pair of letters comes up. The other tenth is only there
 * to be tested on.
 */
export interface Plays {
  ids: Uint8Array;
  /** Pair number p comes up at `places[starts[p]]` up to `places[starts[p + 1] - 1]`, which point at its second letter. */
  starts: Int32Array;
  places: Int32Array;
}

const V = VOCAB.length;
const idOfCode = new Uint8Array(128);
VOCAB.split('').forEach((c, id) => (idOfCode[c.charCodeAt(0)] = id));

export function indexPlays(text: string): Plays {
  const ids = Uint8Array.from({ length: Math.floor(0.9 * text.length) }, (_, i) => idOfCode[text.charCodeAt(i)]);
  const starts = new Int32Array(V * V + 1);
  // The very last letter has nothing after it, so there's no use in finding it.
  for (let i = 1; i < ids.length - 1; i++) starts[ids[i - 1] * V + ids[i] + 1]++;
  for (let p = 0; p < V * V; p++) starts[p + 1] += starts[p];
  const places = new Int32Array(ids.length);
  const free = starts.slice();
  for (let i = 1; i < ids.length - 1; i++) places[free[ids[i - 1] * V + ids[i]]++] = i;
  return { ids, starts, places };
}

let opened: Promise<Plays> | undefined;

export function openPlays(): Promise<Plays> {
  opened ??= fetch('/m18/tinyshakespeare.txt').then(async (answer) => {
    if (!answer.ok) throw new Error(`Asking for the plays got a ${answer.status}`);
    return indexPlays(await answer.text());
  });
  // Without a connection it fails, and the next try should get to ask again.
  opened.catch(() => (opened = undefined));
  return opened;
}

/** For each character, how often it came right after `context` in the plays. */
export function whatFollows({ ids, starts, places }: Plays, context: readonly number[]): readonly number[] {
  const last = context.length - 1;
  if (last < 0) return TIMES;
  if (last === 0) return COUNTS[context[0]];
  const counts = Array<number>(V).fill(0);
  const pair = context[last - 1] * V + context[last];
  for (let p = starts[pair]; p < starts[pair + 1]; p++) {
    let back = 2;
    while (back <= last && ids[places[p] - back] === context[last - back]) back++;
    if (back > last) counts[ids[places[p] + 1]]++;
  }
  return counts;
}

/** Tables that look 0 to 10 letters back: how many of their boxes have something in them. */
export const FILLED = [65, 1380, 11228, 48539, 133293, 264623, 413620, 559503, 684640, 780165, 848616] as const;
/** And their loss on the tenth that wasn't counted, each with the smoothing that suits it best. The first four are COUNTING in lib/m18/text.ts. */
export const LOSS = [3.35, 2.48, 2.05, 1.78, 1.75, 1.98, 2.34, 2.75, 3.14, 3.46, 3.7] as const;
