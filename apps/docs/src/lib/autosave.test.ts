import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Autosave } from './autosave';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function setup() {
  const requests: { text: string; leaving: boolean; answer: (ok: boolean) => Promise<void> }[] = [];
  const said: string[] = [];
  const notes = new Autosave(
    (text, { leaving }) =>
      new Promise((resolve) => {
        requests.push({ text, leaving, answer: async (ok) => (resolve(ok), void (await vi.advanceTimersByTimeAsync(0))) });
      }),
    (status) => said.push(status),
  );
  return { requests, said, notes };
}

it('saves once, a moment after the typing stops', async () => {
  const { requests, said, notes } = setup();
  notes.type('a');
  await vi.advanceTimersByTimeAsync(500);
  notes.type('ab');
  await vi.advanceTimersByTimeAsync(800);
  expect(requests.map((r) => r.text)).toEqual(['ab']);
  await requests[0].answer(true);
  expect(said.at(-1)).toBe('saved');
});

it('does not say "saved" about words that are still waiting', async () => {
  const { requests, said, notes } = setup();
  notes.type('one');
  await vi.advanceTimersByTimeAsync(800);
  notes.type('one two');
  await requests[0].answer(true);
  expect(said.at(-1)).toBe('unsaved');
  void notes.save({ leaving: true });
  expect(requests[1]).toMatchObject({ text: 'one two', leaving: true });
});

it('sends nothing on the way out when everything has arrived', async () => {
  const { requests, notes } = setup();
  notes.reset('from the server');
  void notes.save({ leaving: true });
  expect(requests).toEqual([]);
});

it('says so when it fails, and tries the newest words again', async () => {
  const { requests, said, notes } = setup();
  notes.type('one');
  await vi.advanceTimersByTimeAsync(800);
  await requests[0].answer(false);
  expect(said.at(-1)).toBe('failed');
  void notes.save();
  await requests[1].answer(true);
  expect([requests[1].text, said.at(-1)]).toEqual(['one', 'saved']);
});

it('ignores an old answer once a newer save is on its way', async () => {
  const { requests, said, notes } = setup();
  notes.type('one');
  await vi.advanceTimersByTimeAsync(800);
  notes.type('one two');
  await vi.advanceTimersByTimeAsync(800);
  await requests[0].answer(false);
  expect(said.at(-1)).toBe('unsaved');
  await requests[1].answer(true);
  expect(said.at(-1)).toBe('saved');
});
