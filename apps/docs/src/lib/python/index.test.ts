import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/** Workers that do what `behave` says, and a list of the ones there have been. */
class FakeWorker {
  static all: FakeWorker[] = [];
  static behave: (worker: FakeWorker, job: { source: string } | null) => void;
  onmessage: (e: { data: unknown }) => void = () => {};
  onerror: (e: { message: string }) => void = () => {};
  stopped = false;
  constructor() {
    FakeWorker.all.push(this);
    queueMicrotask(() => FakeWorker.behave(this, null));
  }
  postMessage(job: { source: string }) {
    queueMicrotask(() => FakeWorker.behave(this, job));
  }
  terminate() {
    this.stopped = true;
  }
  say = (data: unknown) => void (this.stopped || this.onmessage({ data }));
}
const works: typeof FakeWorker.behave = (worker, job) => worker.say(job ? { printed: job.source, values: [], error: null } : 'ready');

let runPython: typeof import('./index').runPython;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  vi.stubGlobal('Worker', FakeWorker);
  FakeWorker.all = [];
  FakeWorker.behave = works;
  ({ runPython } = await import('./index'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('runs programs one after another, in the same Python', async () => {
  const ran = await Promise.all([runPython('one'), runPython('two')]);
  expect(ran.map((r) => r.printed)).toEqual(['one', 'two']);
  expect(FakeWorker.all).toHaveLength(1);
});

it.each([
  ['never says anything', () => {}],
  ["can't find its files", (w: FakeWorker) => w.say('failed')],
  ['breaks', (w: FakeWorker) => w.onerror({ message: 'x' })],
])('gives up on a download that %s, and tries again the next time', async (_, behave) => {
  FakeWorker.behave = behave;
  const failed = expect(runPython('one')).rejects.toThrow("didn't download");
  await vi.advanceTimersByTimeAsync(121_000);
  await failed;
  FakeWorker.behave = works;
  expect((await runPython('two')).printed).toBe('two');
  expect(FakeWorker.all.map((w) => w.stopped)).toEqual([true, false]);
});

it('tries again after a browser that refused to start it', async () => {
  vi.stubGlobal('Worker', class { constructor() { throw new Error('blocked'); } });
  await expect(runPython('one')).rejects.toThrow('blocked');
  vi.stubGlobal('Worker', FakeWorker);
  expect((await runPython('two')).printed).toBe('two');
});

it('stops a loop that never ends, and the next program gets a new Python', async () => {
  FakeWorker.behave = (worker, job) => void (job?.source === 'while True: pass' || works(worker, job));
  const endless = runPython('while True: pass', ['a']);
  const next = runPython('two');
  await vi.advanceTimersByTimeAsync(11_000);
  expect(await endless).toMatchObject({ values: [null], error: { kind: 'Stopped' } });
  expect((await next).printed).toBe('two');
  expect(FakeWorker.all).toHaveLength(2);
});
