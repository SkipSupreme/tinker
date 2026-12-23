import { describe, expect, it } from 'vitest';
import { getBatch, M18_CONFIG, type CorpusBundle, type Engine } from './engine';
import { heldOutLoss, readSeed, RECIPE, train, type TrainEvent } from './train';

/** An engine that only counts what it is asked to do. */
function pretend(losses: (step: number) => number = () => 2) {
  const done = { steps: 0 };
  const engine = {
    cfg: M18_CONFIG,
    loadParameters() {},
    initTraining() {},
    trainStep: async () => losses(++done.steps),
    valLoss: async () => 2,
    forward: async () => new Float32Array(M18_CONFIG.contextLen * M18_CONFIG.vocabSize),
  } as unknown as Engine;
  return { engine, done };
}
const ids = Int32Array.from({ length: 500 }, (_, i) => i % 65);
const corpus: CorpusBundle = { trainIds: ids, valIds: ids, vocabSize: 65, vocab: '' };
const recipe = { ...RECIPE, steps: 20, warmup: 2, batch: 1 };

describe('train', () => {
  it('says which look a page belongs to while it is still writing it', async () => {
    const { engine } = pretend();
    let last = '';
    for await (const event of train(engine, corpus, recipe, { stops: [5] })) {
      if (event.kind !== 'writing' || event.stop.step !== 5) continue;
      expect(event.stop.loss).toBe(2);
      expect(event.stop.text.length).toBeGreaterThan(last.length);
      last = event.stop.text;
    }
    expect(last).toHaveLength('ROMEO:\n'.length + 240);
  });

  it('looks at the model at every stop, and at the end', async () => {
    const { engine, done } = pretend();
    const at: number[] = [];
    for await (const event of train(engine, corpus, recipe, { stops: [0, 5, 20] })) if (event.kind === 'stop') at.push(event.stop.step);
    expect(at).toEqual([0, 5, 20]);
    expect(done.steps).toBe(20);
  });

  it.each<TrainEvent['kind']>(['step', 'writing', 'stop'])('takes no step more when it is told to stop during a "%s"', async (kind) => {
    const { engine, done } = pretend();
    let isEnough = false;
    const at: number[] = [];
    for await (const event of train(engine, corpus, recipe, { stops: [5, 20], enough: () => isEnough })) {
      if (event.kind === 'stop') at.push(event.stop.step);
      if (event.kind === kind && done.steps === 5) isEnough = true;
    }
    expect(done.steps).toBe(5);
    expect(at).toEqual([5]);
  });

  it('gives up once the loss is no longer a number', async () => {
    const { engine, done } = pretend((step) => (step === 3 ? Number.NaN : 2));
    for await (const _ of train(engine, corpus, recipe));
    expect(done.steps).toBe(3);
  });
});

describe('heldOutLoss', () => {
  it('measures every recipe on the same text', async () => {
    const readBy = async (batch: number) => {
      const read: number[] = [];
      const engine = { cfg: M18_CONFIG, valLoss: async (x: Int32Array) => (read.push(...x), 2) } as unknown as Engine;
      expect(await heldOutLoss(engine, corpus, batch)).toBe(2);
      return read.join();
    };
    const ours = await readBy(RECIPE.batch);
    for (const batch of [8, 16, 64]) expect(await readBy(batch)).toBe(ours);
  });
});

describe('getBatch', () => {
  const pieceOf = (length: number) => getBatch(ids.subarray(0, length), 1, 8, () => 0.999);

  it('asks for the letter after each one', () => {
    const { x, y } = pieceOf(12);
    expect([...x]).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
    expect([...y]).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('refuses a text with no room for one piece, instead of making up letters', () => {
    expect(pieceOf(10).x).toHaveLength(8);
    expect(() => pieceOf(9)).toThrow(/too short/);
  });
});

describe('readSeed', () => {
  it('keeps what someone typed, without what nobody can see', () => {
    expect(readSeed('  to be \u0001or not ')).toBe('to be or not');
    expect(readSeed('ハムレット 🦦')).toBe('ハムレット 🦦');
    expect(readSeed('half an otter \ud83e')).toBe('half an otter');
    expect(readSeed('ham\u200blet\ufeff')).toBe('hamlet');
  });
  it('falls back on ours', () => {
    expect(readSeed(' \u0007 ')).toBe('hamlet');
  });
});
