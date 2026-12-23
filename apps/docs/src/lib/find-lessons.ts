/**
 * The search on the course page. Besides titles and summaries it knows the words that
 * lessons print in bold, the titles of their steps and the code in them, which
 * scripts/gen-step-prompts.mjs collects in generated/steps.json.
 */
export interface SearchedStep {
  id: string;
  title: string;
  /** The words it introduces. */
  terms: string[];
  code: string[];
}
export interface SearchedLesson {
  title: string;
  module: string;
  summary: string;
  concepts: string[];
  steps: readonly SearchedStep[];
}

export interface Hit {
  slug: string;
  /** The step that explains it, if one does. */
  step: { id: string; title: string } | null;
}
/** What people call something, and what the course calls it. Only for names that find nothing, or the wrong thing, by themselves. */
export const OTHER_NAMES: Record<string, string> = {
  'skip connection': 'residual connection',
  resnet: 'residual connection',
  regularization: 'weight decay',
  mse: 'least squares',
  'gradient descent': 'gd',
  backprop: 'backward pass',
  backpropagation: 'backward pass',
  autograd: 'backward pass',
  autodiff: 'backward pass',
  vjp: 'backward pass',
  micrograd: 'Value class',
  inference: 'sampling',
  generation: 'sampling',
  'nucleus sampling': 'top-p',
  cdf: 'cumulative distribution',
  'relative entropy': 'KL divergence',
  'normal distribution': 'Gaussian',
  'bell curve': 'Gaussian',
  'expected value': 'expectation',
  average: 'mean',
  'layer normalization': 'LayerNorm',
  'batch normalization': 'BatchNorm',
  'rotary embedding': 'RoPE',
  'positional embedding': 'positional encoding',
  'feed forward': 'MLP',
  mha: 'multi-head',
  initialization: 'Xavier',
  'kaiming initialization': 'He',
  minibatch: 'batch',
  matrices: 'matrix',
  'inner product': 'dot product',
  foil: 'distributing',
};

/** Words as people type them. A capital, a hyphen or one s more or less makes no difference. */
export const wordsOf = (text: string): string[] =>
  text
    .normalize('NFKD')
    .replace(/\p{M}|['’]/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => (word.length > 3 ? word.replace(/s$/, '') : word));

const known = new Map<string, string[]>();
/** The same phrases come by again with every letter somebody types. */
function wordsIn(phrase: string): string[] {
  const words = known.get(phrase) ?? wordsOf(phrase);
  known.set(phrase, words);
  return words;
}

/** What they typed fits a word from its start on. One or two letters have to be all of it, or "nn" would bring up nothing but noise. */
const fits = (typed: string, word: string) => word === typed || (typed.length > 2 && word.startsWith(typed));
const has = (words: readonly string[], typed: readonly string[]) => typed.every((t) => words.some((word) => fits(t, word)));

/** Where the words turn up, and how much that says about a lesson. */
const WEIGHT = { title: 6, term: 5, step: 4, concept: 3, code: 2, elsewhere: 1 };

function rate(lesson: SearchedLesson, typed: readonly string[]): { score: number; step: Hit['step'] } {
  const inside = (phrases: readonly string[]) => phrases.some((p) => has(wordsIn(p), typed));
  const { steps } = lesson;
  const [term, title, code] = [steps.find((s) => inside(s.terms)), steps.find((s) => inside([s.title])), steps.find((s) => inside(s.code))];
  const everything = [lesson.title, lesson.module, lesson.summary, ...lesson.concepts, ...steps.flatMap((s) => [s.title, ...s.terms])];
  const score = inside([lesson.title])
    ? WEIGHT.title
    : term
      ? WEIGHT.term
      : title
        ? WEIGHT.step
        : inside(lesson.concepts)
          ? WEIGHT.concept
          : code
            ? WEIGHT.code
            : has(everything.flatMap(wordsIn), typed)
              ? WEIGHT.elsewhere
              : 0;
  const step = term ?? title ?? code;
  return { score, step: step ? { id: step.id, title: step.title } : null };
}

/** What they typed, and what the course calls that. */
function meanings(typed: string): string[][] {
  const words = wordsOf(typed);
  const ours = Object.entries(OTHER_NAMES).filter(([other]) => wordsIn(other).join(' ') === words.join(' '));
  return [words, ...ours.map(([, name]) => wordsIn(name))];
}

/** The best ones first, and otherwise in the order of the course. */
export function findLessons(lessons: ReadonlyMap<string, SearchedLesson>, typed: string): Hit[] {
  const wanted = meanings(typed);
  if (wanted[0].length === 0) return [];
  return [...lessons]
    .map(([slug, lesson]) => ({ slug, ...wanted.map((words) => rate(lesson, words)).sort((a, b) => b.score - a.score)[0] }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ slug, step }) => ({ slug, step }));
}
