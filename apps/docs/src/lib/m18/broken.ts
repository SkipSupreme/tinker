import { RECIPE, type Recipe } from './train';

/** What can be wrong with a run, and what each of them does to one. */
export const FAULTS = {
  hot: { name: 'The learning rate is too high', does: 'With steps that are too big, the loss jumps about or climbs.' },
  cold: { name: 'The learning rate is too low', does: 'With steps that are too small, the loss creeps down and is still high at the end.' },
  starved: { name: 'It has almost nothing to read', does: 'With next to nothing to read, a model learns it by heart and recites it.' },
  leak: { name: 'It can see the answers', does: 'A model that sees the answers only learns to copy them, so on its own it has nothing to say.' },
} as const;
export type Fault = keyof typeof FAULTS;

export interface Broken {
  fault: Fault;
  recipe: Recipe;
  /** What this run does. It comes after what the wrong guess would have done. */
  look: string;
  /** Said once they have named it. */
  why: string;
}

const short = { ...RECIPE, seed: 'zoo', steps: 300, warmup: 30 };
export const BROKEN_STOPS = [0, 50, 100, 200, 300];

/** Four recipes with one thing wrong in each. scripts/m18/record-run.mjs keeps a recording of them. */
export const BROKEN: Broken[] = [
  {
    fault: 'starved',
    recipe: { ...short, text: 145 },
    look: 'This one goes down to almost nothing while the dots climb, and what it writes comes straight from the play.',
    why: "It had the first 144 characters of the play to read and nothing else, over and over. By now it can recite them. On anything else it does far worse than guessing at random, because it's sure of itself and wrong.",
  },
  {
    fault: 'cold',
    recipe: { ...short, lr: 3e-5 },
    look: 'This one goes down without a single jump, and the dots go with it. But look how far it gets next to the gray line.',
    why: "The learning rate was 0.00003, a hundredth of ours. Nothing is broken. It's learning, only so slowly that after 300 steps it still writes noise.",
  },
  {
    fault: 'leak',
    recipe: { ...short, unshifted: true },
    look: 'This one goes straight to zero, and all it writes is line breaks.',
    why: 'Someone forgot to shift the targets by one, so the answer to every question was the last letter of the question. The model learned to repeat it, and here the last letter is a line break. People really do write this bug.',
  },
  {
    fault: 'hot',
    recipe: { ...short, lr: 1 },
    look: 'This one gets worse before it gets better. Look at the first hundred steps.',
    why: 'The learning rate was 1, about 300 times ours. Every step overshoots, so the loss climbs before it settles. Where it settles is what you score for knowing which letters are common and nothing else. Read the text again. It has the right letters in no order at all.',
  },
];
