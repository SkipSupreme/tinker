import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearLocalLessons, readLocalLessons, readStep, recordLocalFinish, recordLocalView, setLessonFinished, writeStep } from './local-progress';
import { nextLesson, type LessonProgress } from './my-progress';

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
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
    localStorage.setItem('tinker:lesson:a:unlocked', 'NaN');
    expect(readStep('a')).toBe(0);
  });

  it('works when storage is blocked', () => {
    const blocked = () => { throw new Error('SecurityError'); };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
    expect(() => { recordLocalView('a'); writeStep('a', 2); clearLocalLessons(); }).not.toThrow();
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
    ['a gap once the end is reached', at({ a: [true, 1], c: [true, 2], d: [true, 3] }), 'b'],
    ['nothing once all are finished', at({ a: [true, 1], b: [true, 1], c: [true, 1], d: [true, 1] }), null],
  ])('%s', (_name, progress, expected) => {
    expect(nextLesson(order, progress)).toBe(expected);
  });
});
