import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GpuGone, M18_CONFIG } from './engine';
import { Run } from './run.svelte';
import { RECIPE } from './train';

/** What the next engine reads back as its weights, and how long it takes to start. */
let weights = new Float32Array([1, 2]);
let slow: Promise<void>[] = [];
let trouble: Error | null = null;
vi.mock('./model', () => ({
  startEngine: async () => {
    await slow.shift();
    return {
      cfg: M18_CONFIG,
      loadParameters() {},
      initTraining() {},
      // Long enough for someone to press a button in between.
      trainStep: () => new Promise((done, fail) => setTimeout(() => (trouble ? fail(trouble) : done(2)), 1)),
      valLoss: async () => 2,
      forward: async () => new Float32Array(M18_CONFIG.contextLen * M18_CONFIG.vocabSize),
      readWeights: async () => weights,
      destroy() {},
    };
  },
  onGpu: () => () => new Promise((done) => setTimeout(done, 0, new Float32Array(M18_CONFIG.vocabSize))),
}));
vi.mock('./engine', async (real) => {
  const ids = Int32Array.from({ length: 500 }, (_, i) => i % 65);
  return { ...(await real<typeof import('./engine')>()), loadTinyShakespeare: async () => ({ trainIds: ids, valIds: ids, vocabSize: 65, vocab: '' }) };
});
beforeEach(() => vi.stubGlobal('document', { visibilityState: 'hidden', addEventListener() {}, removeEventListener() {} }));
afterEach(() => {
  weights = new Float32Array([1, 2]);
  slow = [];
  trouble = null;
  vi.unstubAllGlobals();
});

const recipe = (seed: string) => ({ ...RECIPE, seed, steps: 4, warmup: 1, batch: 1 });

describe('Run', () => {
  it('finishes, and says so', async () => {
    const run = new Run();
    expect(await run.start(recipe('a'), [])).toBe(true);
    expect(run.phase).toBe('finished');
    expect(run.log.loss).toEqual([2, 2, 2, 2]);
  });

  it('tells whoever started it that another run took over', async () => {
    const run = new Run();
    let open = () => {};
    slow = [new Promise((done) => (open = done))];
    const first = run.start(recipe('a'), []);
    const second = run.start(recipe('b'), []);
    expect(await second).toBe(true);
    open();
    expect(await first).toBe(false);
    expect(run.phase).toBe('finished');
    expect(run.log.recipe.seed).toBe('b');
  });

  it('does not call a model finished when one of its weights is not a number', async () => {
    weights = new Float32Array([1, Number.NaN]);
    const run = new Run();
    await run.start(recipe('a'), []);
    expect(run.phase).toBe('blownUp');
  });

  it.each([
    [new GpuGone('asleep'), /laptop sleeps/],
    [new Error('out of memory'), /went wrong on the GPU/],
  ])('says what happened when the GPU gives up: %s', async (error, says) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    trouble = error;
    const run = new Run();
    await run.start(recipe('a'), []);
    expect(run.phase).toBe('failed');
    expect(run.problem).toMatch(says);
  });

  it('keeps the step it is told to stop at, even from a pause', async () => {
    const run = new Run();
    const over = run.start({ ...recipe('a'), steps: 500 }, []);
    await vi.waitUntil(() => run.steps > 1, { interval: 1 });
    run.pause();
    await new Promise((done) => setTimeout(done, 20));
    const at = run.steps;
    run.finishHere();
    await over;
    expect(run.steps).toBe(at);
    expect(at).toBeLessThan(500);
    expect(run.phase).toBe('finished');
  });

  it('finishes its page first when it is stopped in the middle of writing one', async () => {
    const run = new Run();
    const over = run.start({ ...recipe('a'), steps: 500 }, [2]);
    await vi.waitUntil(() => run.isWriting && run.stops[0].text.length > 20, { interval: 0 });
    run.pause();
    await new Promise((done) => setTimeout(done, 20));
    expect(run.isWriting).toBe(true);
    expect(run.stops).toEqual([{ step: 2, loss: 2, text: expect.any(String) }]);
    const half = run.stops[0].text;
    run.finishHere();
    await over;
    expect(run.steps).toBe(2);
    expect(run.stops).toHaveLength(1);
    expect(run.isWriting).toBe(false);
    expect(run.stops[0].text.length).toBeGreaterThan(half.length);
    expect(run.phase).toBe('finished');
  });
});
