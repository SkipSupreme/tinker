import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flattenParams, M18_CONFIG, readCheckpoint, seededInitWeights } from './engine';
import { fileName, keepModel, savedModel, toFile } from './saved';
import { RECIPE, type RunLog } from './train';

const files = new Map<string, Response>();
let isFull = false;
const wait = () => new Promise((done) => setTimeout(done, Math.random() * 5));
const shelf = {
  async put(url: string, response: Response) {
    await wait();
    if (isFull) throw new DOMException('No room', 'QuotaExceededError');
    files.set(url, response);
  },
  async match(url: string) {
    await wait();
    return files.get(url)?.clone();
  },
  async delete(url: string) {
    await wait();
    return files.delete(url);
  },
};
beforeEach(() => vi.stubGlobal('caches', { open: async () => shelf }));
afterEach(() => {
  files.clear();
  isFull = false;
  vi.unstubAllGlobals();
});

const logOf = (seed: string): RunLog => ({ recipe: { ...RECIPE, seed }, loss: [4, 3], stops: [{ step: 2, loss: 3, text: `${seed}\n` }] });
const fileOf = (text: string) => new Blob([text]);
const read = async () => {
  const saved = await savedModel();
  return saved && { file: new TextDecoder().decode(saved.file), run: saved.run };
};

describe('the model in this browser', () => {
  it('comes back with the log of its run', async () => {
    expect(await savedModel()).toBeNull();
    expect(await keepModel(fileOf('a'), logOf('a'))).toBe(true);
    expect(await read()).toEqual({ file: 'a', run: logOf('a') });
  });

  it('has no log when it came from a file', async () => {
    await keepModel(fileOf('a'), logOf('a'));
    await keepModel(fileOf('b'), null);
    expect(await read()).toEqual({ file: 'b', run: null });
  });

  it('never has the log of another run, whichever tab is faster', async () => {
    for (let i = 0; i < 20; i++) {
      await Promise.all(['a', 'b'].map((run) => keepModel(fileOf(run), logOf(run))));
      const saved = await read();
      expect(saved!.run!.recipe.seed).toBe(saved!.file);
    }
  });

  it('opens without its log when the log is damaged', async () => {
    const record = new FormData();
    record.set('file', fileOf('a'));
    record.set('run', '{"recipe":');
    files.set('/m18/mine', new Response(record));
    expect(await read()).toEqual({ file: 'a', run: null });
  });

  it('is still the old one, log and all, when there is no room for the new one', async () => {
    await keepModel(fileOf('a'), logOf('a'));
    isFull = true;
    expect(await keepModel(fileOf('b'), logOf('b'))).toBe(false);
    expect(await read()).toEqual({ file: 'a', run: logOf('a') });
  });
});

describe('fileName', () => {
  it.each([
    ['hamlet', 'tinker-hamlet-2000.bin'],
    ['to be, or not/to be', 'tinker-to-be-or-not-to-be-2000.bin'],
    ['ハムレット', 'tinker-ハムレット-2000.bin'],
    ['हैमलेट 2', 'tinker-हैमलेट-2-2000.bin'],
    ['🦦', 'tinker-2000.bin'],
  ])('names the file after the seed: %s', (seed, name) => {
    expect(fileName(seed, 2000)).toBe(name);
  });
});

describe('toFile', () => {
  it.each(['ハ'.repeat(40), '"'.repeat(40), '🦦'.repeat(20)])('has room for forty characters of any kind: %s', async (seed) => {
    const weights = flattenParams(seededInitWeights(M18_CONFIG, seed), M18_CONFIG);
    const log = { ...logOf(seed), stops: [{ step: 5000, loss: 1.7931324324123456, text: '' }] };
    const file = await (await toFile(weights, log)).arrayBuffer();
    expect(readCheckpoint(file, M18_CONFIG).meta.seed).toBe(seed);
  });
});
