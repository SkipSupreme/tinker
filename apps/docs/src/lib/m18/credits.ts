// The programs a training step runs. Each act has them in order of appearance, and
// zeroBuffer, which only tidies up, comes at the end.
// credits.test.ts checks the names, and scripts/m18/check-engine.mjs checks the order and counts the runs.
import type { KernelSources } from './engine';

export type Shader = keyof KernelSources;

/**
 * How often one training step runs each of them. The exception is scaleInPlace,
 * which has nothing to do unless the gradient is too long.
 */
export const RUNS: Record<Shader, number> = {
  embeddingGather: 1,
  layerNorm: 9,
  matmul: 17,
  causalSdpa: 4,
  residualAdd: 8,
  gelu: 4,
  matmulRhsT: 17,
  softmaxCrossEntropyBwd: 1,
  matmulLhsT: 17,
  causalSdpaBwd: 4,
  geluBwd: 4,
  lnBwd: 9,
  lnBwdParams: 9,
  addInto: 8,
  embeddingBwdWte: 1,
  embeddingBwdWpe: 1,
  sumOfSquares: 36,
  scaleInPlace: 36,
  adamwStep: 36,
  zeroBuffer: 40,
};

const RESCALING = RUNS.scaleInPlace;
export const TOTAL = { usual: Object.values(RUNS).reduce((a, b) => a + b, 0) - RESCALING, rescaling: RESCALING };

export interface Credit {
  /** What it does. */
  job: string;
  shaders: Shader[];
  /** Whose idea it was. */
  idea?: string;
  lesson?: { slug: string; title: string };
}

export const CREDITS: { title: string; parts: Credit[] }[] = [
  {
    title: 'The guess',
    parts: [
      {
        job: 'Turns each character into 64 numbers, and adds 64 more for its place',
        shaders: ['embeddingGather'],
        idea: 'Yoshua Bengio, Réjean Ducharme, Pascal Vincent and Christian Jauvin, 2003, and for the places Jonas Gehring, Michael Auli, David Grangier, Denis Yarats and Yann Dauphin, 2017',
        lesson: { slug: 'why-bigrams-arent-enough', title: "Why bigrams aren't enough" },
      },
      {
        job: 'Keeps the numbers from growing or fading on the way',
        shaders: ['layerNorm'],
        idea: 'Jimmy Lei Ba, Jamie Ryan Kiros and Geoffrey Hinton, 2016',
        lesson: { slug: 'normalize-what-exactly', title: 'Normalize what, exactly?' },
      },
      {
        job: 'Multiplies by the weights',
        shaders: ['matmul'],
        idea: 'Arthur Cayley, 1858',
        lesson: { slug: 'matrix-as-transformation', title: 'A matrix is a transformation' },
      },
      {
        job: 'Lets every character look back at the ones before it',
        shaders: ['causalSdpa'],
        idea: 'Dzmitry Bahdanau, Kyunghyun Cho and Yoshua Bengio, 2014, then Ashish Vaswani, Noam Shazeer, Niki Parmar, Jakob Uszkoreit, Llion Jones, Aidan Gomez, Łukasz Kaiser and Illia Polosukhin, 2017',
        lesson: { slug: 'soft-dictionary-lookup', title: 'Soft dictionary lookup' },
      },
      {
        job: 'Adds what a layer found to what was already there',
        shaders: ['residualAdd'],
        idea: 'Kaiming He, Xiangyu Zhang, Shaoqing Ren and Jian Sun, 2015',
        lesson: { slug: 'residual-stream-as-the-object', title: 'The residual stream' },
      },
      {
        job: 'Puts the bend in',
        shaders: ['gelu'],
        idea: 'Dan Hendrycks and Kevin Gimpel, 2016',
        lesson: { slug: 'the-activation-zoo', title: 'ReLU, and the activation zoo' },
      },
      {
        job: 'Compares the result with all 65 characters, once. The other 16 times it hands the blame back through the weights',
        shaders: ['matmulRhsT'],
        idea: 'Ofir Press and Lior Wolf, 2016',
        lesson: { slug: 'dot-products', title: 'Dot product, the alignment number' },
      },
    ],
  },
  {
    title: 'The blame',
    parts: [
      {
        job: 'Scores the guess, and says which way each of the 65 should move',
        shaders: ['softmaxCrossEntropyBwd'],
        idea: 'Claude Shannon, 1948',
        lesson: { slug: 'why-classifiers-have-softmax', title: 'Why classifiers have a softmax head' },
      },
      {
        job: 'Works out how much of the blame each weight has to answer for',
        shaders: ['matmulLhsT'],
        idea: 'Seppo Linnainmaa, 1970, then David Rumelhart, Geoffrey Hinton and Ronald Williams, 1986',
        lesson: { slug: 'from-scalars-to-tensors', title: 'From scalars to tensors' },
      },
      {
        job: 'Back through the normalizing',
        shaders: ['lnBwd', 'lnBwdParams'],
        lesson: { slug: 'jacobians-and-chaining', title: 'Jacobians and the chain rule' },
      },
      {
        job: 'Back through the bend',
        shaders: ['geluBwd'],
        idea: 'Gottfried Wilhelm Leibniz, 1676',
        lesson: { slug: 'the-chain-rule', title: 'The chain rule' },
      },
      {
        job: 'Adds up blame that arrives from two sides',
        shaders: ['addInto'],
        lesson: { slug: 'build-the-value-class', title: 'Build the Value class' },
      },
      {
        job: 'Back through attention',
        shaders: ['causalSdpaBwd'],
        lesson: { slug: 'walk-it-backward', title: 'Walk it backward' },
      },
      {
        job: 'Hands the last of it to the characters and the places',
        shaders: ['embeddingBwdWte', 'embeddingBwdWpe'],
        lesson: { slug: 'backward-pass-jvp', title: 'Why training runs backward' },
      },
    ],
  },
  {
    title: 'The step',
    parts: [
      {
        job: 'Shortens a step that would be too long',
        shaders: ['sumOfSquares', 'scaleInPlace'],
        idea: 'Razvan Pascanu, Tomas Mikolov and Yoshua Bengio, 2013',
        lesson: { slug: 'schedules-and-pathologies', title: 'The whole recipe, and how runs go wrong' },
      },
      {
        job: 'Moves all 206,016 weights',
        shaders: ['adamwStep'],
        idea: 'Diederik Kingma and Jimmy Ba, 2014, then Ilya Loshchilov and Frank Hutter, 2017',
        lesson: { slug: 'rmsprop-and-adam', title: 'Adam, and a step size for every weight' },
      },
      { job: 'Clears the stage before the next one', shaders: ['zeroBuffer'] },
    ],
  },
];
