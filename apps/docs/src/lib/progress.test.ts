import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearProgress, dropLocalLessons, isLessonFinished, readDone, readLocalLessons, recordLocalFinish, recordLocalView, setLessonFinished, writeDone } from './local-progress';
import { nextLesson, type LessonProgress } from './my-progress';

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() { return store.size; },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('local progress', () => {
  it('counts views and remembers finishing', () => {
    recordLocalView('a');
    recordLocalView('a');
    recordLocalFinish('a');
    const [row] = readLocalLessons();
    expect(row).toMatchObject({ lesson_slug: 'a', view_count: 2 });
    expect(row.completed_at).not.toBeNull();
  });

  it('keeps the first finish when a lesson is viewed again', () => {
    vi.useFakeTimers({ now: new Date('2026-01-01') });
    recordLocalFinish('a');
    vi.setSystemTime(new Date('2026-02-01'));
    recordLocalView('a');
    recordLocalFinish('a');
    vi.useRealTimers();
    expect(readLocalLessons()[0].completed_at).toBe('2026-01-01T00:00:00.000Z');
  });

  it('recovers lessons finished before finishing was recorded here', () => {
    recordLocalView('old');
    setLessonFinished('old', true);
    expect(readLocalLessons()[0].completed_at).not.toBeNull();
  });

  it('survives junk in storage', () => {
    localStorage.setItem('tinker:progress:v1', '{"not":"a list"}');
    expect(readLocalLessons()).toEqual([]);
    localStorage.setItem('tinker:progress:v1', '[null, 3, {"lesson_slug":"a"}]');
    expect(readLocalLessons()).toEqual([]);
  });

  // One row the server refuses would keep every other lesson out of the account.
  it('repairs a row it can read, so that the server takes it', () => {
    const seen = '2026-01-01T00:00:00.000Z';
    localStorage.setItem('tinker:progress:v1', JSON.stringify([
      { lesson_slug: 'a', last_seen_at: seen, view_count: '3' },
      { lesson_slug: 'b', last_seen_at: seen, view_count: -1.5, first_seen_at: 'yesterday', completed_at: 7 },
      { lesson_slug: '', last_seen_at: seen },
      { lesson_slug: 'x'.repeat(201), last_seen_at: seen },
    ]));
    expect(readLocalLessons()).toEqual([
      { lesson_slug: 'a', first_seen_at: seen, last_seen_at: seen, view_count: 1, completed_at: null },
      { lesson_slug: 'b', first_seen_at: seen, last_seen_at: seen, view_count: 1, completed_at: null },
    ]);
  });

  it('drops only what was sent, not what was written in the meantime', () => {
    vi.useFakeTimers({ now: new Date('2026-01-01') });
    recordLocalView('a');
    recordLocalView('b');
    const sent = readLocalLessons();
    vi.setSystemTime(new Date('2026-01-02'));
    recordLocalFinish('b');
    recordLocalView('c');
    vi.useRealTimers();
    dropLocalLessons(sent);
    expect(readLocalLessons().map((l) => l.lesson_slug)).toEqual(['b', 'c']);
  });

  it('leaves nothing behind for the next person on this computer', () => {
    recordLocalFinish('a');
    setLessonFinished('a', true);
    writeDone('a', 'v1', [true, false]);
    localStorage.setItem('tinker:placement', '{}');
    localStorage.setItem('theme', 'dark');
    clearProgress();
    recordLocalView('a');
    expect(readLocalLessons()).toMatchObject([{ lesson_slug: 'a', completed_at: null }]);
    expect([isLessonFinished('a'), readDone('a', 'v1'), localStorage.getItem('tinker:placement')]).toEqual([false, null, null]);
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it('remembers which steps are done, for the version of the lesson they belong to', () => {
    expect(readDone('a', 'v1')).toBeNull();
    writeDone('a', 'v1', [true, false, true]);
    expect(readDone('a', 'v1')).toEqual([true, false, true]);
    expect(readDone('a', 'v2')).toBeNull();
    // What was stored before December 2026: how many steps, of a lesson that has changed since.
    localStorage.setItem('tinker:lesson:a:unlocked', '5');
    expect(readDone('a', 'v1')).toBeNull();
  });

  it('works when storage is blocked', () => {
    const blocked = () => { throw new Error('SecurityError'); };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked, key: blocked, get length() { return blocked(); } });
    expect(() => { recordLocalView('a'); writeDone('a', 'v1', [true]); dropLocalLessons([]); clearProgress(); }).not.toThrow();
    expect(readLocalLessons()).toEqual([]);
  });
});

describe('nextLesson', () => {
  const order = ['a', 'b', 'c', 'd'];
  const at = (entries: Record<string, [finished: boolean, lastSeen: number]>) =>
    new Map<string, LessonProgress>(Object.entries(entries).map(([k, [finished, lastSeen]]) => [k, { finished, lastSeen }]));

  it.each([
    ['nothing seen', at({}), null],
    ['an unfinished lesson', at({ a: [true, 5], b: [false, 3] }), 'b'],
    ['the newest of two unfinished', at({ a: [false, 1], c: [false, 9] }), 'c'],
    ['the lesson after the newest finished', at({ b: [true, 5] }), 'c'],
    ['where they are, not a lesson they once peeked at', at({ d: [false, 1], a: [true, 5], b: [true, 6] }), 'c'],
    ['a gap once the end is reached', at({ a: [true, 1], c: [true, 2], d: [true, 3] }), 'b'],
    ['nothing once all are finished', at({ a: [true, 1], b: [true, 1], c: [true, 1], d: [true, 1] }), null],
  ])('%s', (_name, progress, expected) => {
    expect(nextLesson(order, progress)).toBe(expected);
  });
});
