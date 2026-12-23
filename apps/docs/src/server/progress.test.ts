import { afterEach, beforeEach, expect, it } from 'vitest';
import { makeTestDb, type TestDb } from '../../tests/support/d1';
import { mergeLessons, MOST_STEPS, newRecord, type LessonRecord } from '../lib/lesson-record';
import { getProgress, mergeProgress } from './progress';
import { lessonView, user as userTbl } from './schema';

const USER = 'u-test';
const NOW = new Date('2026-06-01T00:00:00Z');
const place = { courseSlug: 'ml-math', moduleSlug: 'm5' };
/** Some moments in May, in order. */
const t = (n: number) => Date.UTC(2026, 4, 1) + n;

let db: TestDb;
beforeEach(async () => {
  db = makeTestDb();
  await db.client.insert(userTbl).values({ id: USER, email: 'a@b.co', createdAt: NOW, updatedAt: NOW });
});
afterEach(() => db.close());

const merge = (records: Record<string, LessonRecord>) =>
  mergeProgress(db.client, USER, Object.entries(records).map(([lessonSlug, record]) => ({ ...place, lessonSlug, record })), NOW);

it('keeps what it is given', async () => {
  const a = { firstSeen: t(1), lastSeen: t(5), finished: t(4), restarts: 0, steps: ['One weight, one dial', 'gd-one-step'] };
  await merge({ a });
  expect(await getProgress(db.client, USER)).toEqual({ a });
});

/** Numbers that look random and are the same every time. */
function dice(seed: number): (sides: number) => number {
  return (sides) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * sides);
  };
}
function randomRecord(roll: (sides: number) => number): LessonRecord {
  return {
    firstSeen: t(roll(9)),
    lastSeen: t(roll(9)),
    finished: roll(2) ? t(roll(9)) : null,
    restarts: roll(3),
    steps: ["Don't stop", 'b "quoted"', 'c', 'π'].filter(() => roll(2)).sort(),
  };
}

// The browser has this rule in TypeScript and the server has it in SQL. They have to agree.
it('merges the way the browser does, in any order and any number of times', async () => {
  const roll = dice(7);
  const pairs = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`l${i}`, [randomRecord(roll), randomRecord(roll)] as const]));
  const pick = (which: 0 | 1) => Object.fromEntries(Object.entries(pairs).map(([slug, pair]) => [slug, pair[which]]));
  await merge(pick(0));
  await merge(pick(1));
  await merge(pick(0));
  const saved = await getProgress(db.client, USER);
  for (const [slug, [a, b]] of Object.entries(pairs)) {
    expect(saved[slug], JSON.stringify([a, b])).toEqual(mergeLessons(a, b));
    expect(mergeLessons(b, a)).toEqual(mergeLessons(a, b));
  }
});

it('keeps the first finish, whichever device tells first', async () => {
  const [monday, tuesday] = [NOW.getTime() - 2 * 86_400_000, NOW.getTime() - 86_400_000];
  await merge({ a: { ...newRecord(tuesday), finished: tuesday } });
  await merge({ a: { ...newRecord(monday), finished: monday } });
  expect((await getProgress(db.client, USER)).a.finished).toBe(monday);
});

it('starts a lesson over on every device, and still knows it was finished once', async () => {
  await merge({ a: { ...newRecord(t(1)), finished: t(2), steps: ['x', 'y'] } });
  await merge({ a: { ...newRecord(t(3)), restarts: 1, steps: ['x'] } });
  // The other device hadn't heard.
  await merge({ a: { ...newRecord(t(4)), finished: t(2), steps: ['x', 'y'] } });
  expect((await getProgress(db.client, USER)).a).toMatchObject({ finished: t(2), restarts: 1, steps: ['x'] });
});

it('adds what was done before signing in, however often the account has started the lesson over', async () => {
  const guest = { ...newRecord(t(9)), steps: ['x'], guest: true as const };
  await merge({ a: { ...newRecord(t(1)), restarts: 2, steps: ['y'] } });
  // Twice, because the reply can get lost.
  for (const restarts of [0, 0, 5]) {
    await merge({ a: { ...guest, restarts }, b: { ...guest, restarts: 1 } });
    expect(await getProgress(db.client, USER)).toMatchObject({ a: { restarts: 2, steps: ['x', 'y'] }, b: { restarts: 1, steps: ['x'] } });
  }
});

it('does not grow without end', async () => {
  const some = (from: number) => ({ ...newRecord(t(1)), steps: Array.from({ length: MOST_STEPS }, (_, i) => `step ${1000 + from + i}`) });
  await merge({ a: some(0) });
  await merge({ a: some(50) });
  const kept = (await getProgress(db.client, USER)).a.steps;
  expect(kept).toHaveLength(MOST_STEPS);
  expect(kept).toEqual(mergeLessons(some(0), some(50)).steps);
});

it('takes a whole course at once', async () => {
  const lessons = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`l${i}`, newRecord(t(i))]));
  await merge(lessons);
  expect(Object.keys(await getProgress(db.client, USER))).toHaveLength(200);
});

it('does not believe a clock that is ahead, or one that starts in 1970', async () => {
  const at = (ms: number) => ({ firstSeen: ms, lastSeen: ms, finished: ms, restarts: 0, steps: [] });
  const [opened, now] = [Date.UTC(2026, 3, 1), NOW.getTime()];
  await merge({ a: at(now + 86_400_000), b: at(12_345) });
  expect(await getProgress(db.client, USER)).toEqual({ a: at(now), b: at(opened) });
});

it('reads lessons from before December 2026, and fills in their course', async () => {
  await db.client.insert(lessonView).values({ userId: USER, courseSlug: '', moduleSlug: '', lessonSlug: 'old', firstSeenAt: new Date(1), lastSeenAt: new Date(2), completedAt: new Date(2) });
  expect(await getProgress(db.client, USER)).toEqual({ old: { firstSeen: 1, lastSeen: 2, finished: 2, restarts: 0, steps: [] } });
  await merge({ old: newRecord(t(3)) });
  expect(await db.client.select().from(lessonView)).toMatchObject([place]);
});
