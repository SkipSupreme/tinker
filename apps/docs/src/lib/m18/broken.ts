import { RECIPE, type Recipe } from './train';

/** What can be wrong with a run. */
export const FAULTS = {
  hot: 'The learning rate is too high',
  cold: 'The learning rate is too low',
  starved: 'It has almost nothing to read',
  leak: 'It can see the answers',
} as const;
export type Fault = keyof typeof FAULTS;

export interface Broken {
  fault: Fault;
  recipe: Recipe;
  /** Where to look, for someone who guessed wrong. */
  hint: string;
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
    hint: 'The line and the dots disagree. The dots are text it never trained on.',
    why: "It had the first 144 characters of the play to read and nothing else, over and over. By now it can recite them. On anything else it does far worse than guessing at random, because it's sure of itself and wrong.",
  },
  {
    fault: 'cold',
    recipe: { ...short, lr: 3e-5 },
    hint: "Compare it with the gray line. Is it going wrong, or is it only going slowly?",
    why: "The learning rate was 0.00003, a hundredth of ours. Nothing is broken. It's learning, only so slowly that after 300 steps it still writes noise.",
  },
  {
    fault: 'leak',
    recipe: { ...short, unshifted: true },
    hint: 'The line is almost at zero. Nobody can predict Shakespeare that well. Look at what it writes.',
    why: 'Someone forgot to shift the targets by one, so the answer to every question was the last letter of the question. The model learned to repeat it, and here the last letter is a line break. People really do write this bug. When a loss looks too good, go and look for the answers in the input.',
  },
  {
    fault: 'hot',
    recipe: { ...short, lr: 1 },
    hint: 'Look at the first hundred steps. Which way does the loss go?',
    why: 'The learning rate was 1, about 300 times ours. Every step overshoots, so the loss climbs before it settles. Where it settles is what you score for knowing which letters are common and nothing else. Read the text again. It has the right letters in no order at all.',
  },
];
