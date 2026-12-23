import { describe, expect, it } from 'vitest';
import { PLACES, WEIGHTS } from '../../lib/m18/anatomy';
import { M18_CONFIG } from '../../lib/m18/engine/config';
import { budget, matrices, readable, type Shape } from './budget';

const { vocabSize, contextLen, dModel, nLayer, dFF } = M18_CONFIG;
const yours: Shape = { vocab: vocabSize, context: contextLen, width: dModel, blocks: nLayer, times: dFF / dModel };
const gpt2 = (width: number, blocks: number): Shape => ({ vocab: 50257, context: 1024, width, blocks, times: 4, biases: true });

it('counts what is in the file of the trained model', () => {
  const inFile = (name: RegExp) => PLACES.filter(({ place }) => name.test(place)).reduce((sum, { weights }) => sum + weights, 0);
  const count = budget(yours);
  expect(count.total).toBe(WEIGHTS);
  expect(count.tokens).toBe(inFile(/^Token embedding$/));
  expect(count.positions).toBe(inFile(/^Positions$/));
  // The file keeps the LayerNorm in front of a layer together with the layer.
  expect(count.attention + count.mlp + count.norms).toBe(inFile(/^Block/) + inFile(/^Last norm$/));
  expect(matrices(yours).reduce((sum, { rows, cols }) => sum + rows * cols, 0) + 4 * dModel).toBe(49_408);
});

describe('the sizes in the papers', () => {
  // The GPT-2 paper itself says 117 million for the first one. OpenAI corrected that later.
  it.each([
    ['GPT-2 small', gpt2(768, 12), '124.4 million'],
    ['GPT-2 XL', gpt2(1600, 48), '1.6 billion'],
    ['GPT-3', { ...gpt2(12288, 96), context: 2048 }, '174.6 billion'],
  ])('%s', (_, shape, size) => {
    expect(readable(budget(shape).total)).toBe(size);
  });
});
