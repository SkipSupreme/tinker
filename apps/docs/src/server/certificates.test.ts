import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { makeTestDb, type TestDb } from '../../tests/support/d1';
import { user as userTbl, lessonView } from './schema';
import { finishedOn, getCompletedLessonDates } from './certificates';

let db: TestDb;
const USER = 'u-cert';

beforeEach(async () => {
  db = makeTestDb();
  const now = new Date();
  await db.client.insert(userTbl).values({
    id: USER, email: 'cert@b.co', emailVerified: true, role: 'user', createdAt: now, updatedAt: now,
  });
});
afterEach(() => db.close());

async function seenAt(lessonSlug: string, completedAt: Date | null) {
  const t = completedAt ?? new Date();
  await db.client.insert(lessonView).values({
    userId: USER,
    courseSlug: 'ml-math',
    moduleSlug: 'm5-calculus',
    lessonSlug,
    firstSeenAt: t,
    lastSeenAt: t,
    viewCount: 1,
    completedAt,
  });
}

describe('getCompletedLessonDates', () => {
  it('returns only completed lessons, keyed by slug', async () => {
    const a = new Date('2026-01-02T00:00:00Z');
    await seenAt('lesson-a', a);
    await seenAt('lesson-b', null);
    const dates = await getCompletedLessonDates(db.client, USER);
    expect(dates.size).toBe(1);
    expect(dates.get('lesson-a')?.getTime()).toBe(a.getTime());
    expect(dates.has('lesson-b')).toBe(false);
  });

  it('is empty for a user with no views', async () => {
    const dates = await getCompletedLessonDates(db.client, USER);
    expect(dates.size).toBe(0);
  });
});

const [a, b] = [{ slug: 'a' }, { slug: 'b' }];
const [early, late] = [new Date('2026-01-02'), new Date('2026-03-04')];

describe('finishedOn', () => {
  it('is the day the last lesson was finished, whatever the order', () => {
    expect(finishedOn([a, b], new Map([['a', late], ['b', early]]))).toEqual(late);
  });
  it('is null while a lesson is missing', () => {
    expect(finishedOn([a, b], new Map([['a', early]]))).toBeNull();
  });
  it('is null for nothing at all, so an empty module has no certificate', () => {
    expect(finishedOn([], new Map())).toBeNull();
  });
  it('ignores lessons from elsewhere', () => {
    expect(finishedOn([a], new Map([['a', early], ['z', late]]))).toEqual(early);
  });
});
