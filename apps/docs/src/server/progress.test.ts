import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { makeTestDb, type TestDb } from '../../tests/support/d1';
import { user as userTbl, lessonView } from './schema';
import {
  recordView,
  recordCompletion,
  mergeAnonProgress,
  getMostRecent,
  getCompletedLessons,
  type AnonProgressEntry,
} from './progress';

let db: TestDb;
const USER = 'u-test';

async function seedUser() {
  const now = new Date();
  await db.client.insert(userTbl).values({
    id: USER,
    email: 'a@b.co',
    emailVerified: true,
    role: 'user',
    createdAt: now,
    updatedAt: now,
  });
}

beforeEach(async () => {
  db = makeTestDb();
  await seedUser();
});
afterEach(() => db.close());

describe('recordView', () => {
  it('inserts a new lesson_view on first call', async () => {
    await recordView(db.client, USER, {
      courseSlug: 'ml-math',
      moduleSlug: 'm5',
      lessonSlug: 'derivative',
    });
    const rows = db.client.select().from(lessonView).all();
    expect(rows).toHaveLength(1);
    expect(rows[0].viewCount).toBe(1);
  });

  it('increments view_count and updates last_seen_at on subsequent calls', async () => {
    await recordView(db.client, USER, {
      courseSlug: 'ml-math',
      moduleSlug: 'm5',
      lessonSlug: 'derivative',
    });
    const first = db.client
      .select()
      .from(lessonView)
      .where(and(eq(lessonView.userId, USER), eq(lessonView.lessonSlug, 'derivative')))
      .get();

    await new Promise((r) => setTimeout(r, 10));

    await recordView(db.client, USER, {
      courseSlug: 'ml-math',
      moduleSlug: 'm5',
      lessonSlug: 'derivative',
    });
    const second = db.client
      .select()
      .from(lessonView)
      .where(and(eq(lessonView.userId, USER), eq(lessonView.lessonSlug, 'derivative')))
      .get();

    expect(second!.viewCount).toBe(2);
    expect(second!.lastSeenAt.getTime()).toBeGreaterThanOrEqual(first!.lastSeenAt.getTime());
    expect(second!.firstSeenAt.getTime()).toBe(first!.firstSeenAt.getTime());
  });

  it('isolates by user', async () => {
    const now = new Date();
    await db.client.insert(userTbl).values({
      id: 'other',
      email: 'c@d.co',
      emailVerified: true,
      role: 'user',
      createdAt: now,
      updatedAt: now,
    });
    await recordView(db.client, USER, {
      courseSlug: 'ml-math',
      moduleSlug: 'm5',
      lessonSlug: 'derivative',
    });
    await recordView(db.client, 'other', {
      courseSlug: 'ml-math',
      moduleSlug: 'm5',
      lessonSlug: 'derivative',
    });
    const rows = db.client.select().from(lessonView).all();
    expect(rows).toHaveLength(2);
  });
});

const derivative = { courseSlug: 'ml-math', moduleSlug: 'm5', lessonSlug: 'derivative' };
const chainRule = { ...derivative, lessonSlug: 'chain-rule' };
const rowFor = (lessonSlug: string) =>
  db.client
    .select()
    .from(lessonView)
    .where(and(eq(lessonView.userId, USER), eq(lessonView.lessonSlug, lessonSlug)))
    .get()!;
const pause = () => new Promise((r) => setTimeout(r, 10));

describe('recordCompletion', () => {
  it('sets completedAt, and finishing again keeps the first date', async () => {
    await recordView(db.client, USER, derivative);
    await recordCompletion(db.client, USER, derivative);
    const first = rowFor('derivative').completedAt;
    expect(first).toBeInstanceOf(Date);
    await pause();
    await recordCompletion(db.client, USER, derivative);
    expect(rowFor('derivative').completedAt).toEqual(first);
  });

  it('records the course even when the visit was never counted', async () => {
    await recordCompletion(db.client, USER, derivative);
    expect(rowFor('derivative')).toMatchObject({ courseSlug: 'ml-math', moduleSlug: 'm5', viewCount: 0 });
  });

  it('repairs a row that was saved with a blank course', async () => {
    await recordCompletion(db.client, USER, { ...derivative, courseSlug: '', moduleSlug: '' });
    await recordView(db.client, USER, derivative);
    expect(rowFor('derivative')).toMatchObject({ courseSlug: 'ml-math', moduleSlug: 'm5', viewCount: 1 });
  });
});

describe('mergeAnonProgress', () => {
  const entry = (over: Partial<AnonProgressEntry> = {}): AnonProgressEntry => ({
    ...derivative,
    firstSeenAt: new Date('2026-01-01T00:00:00Z'),
    lastSeenAt: new Date('2026-01-01T00:01:00Z'),
    viewCount: 1,
    completedAt: null,
    ...over,
  });

  it('brings finished lessons along', async () => {
    const completedAt = new Date('2026-01-01T00:01:00Z');
    await mergeAnonProgress(db.client, USER, [entry({ completedAt })]);
    expect(rowFor('derivative').completedAt).toEqual(completedAt);
  });

  it('never undoes a finish', async () => {
    await recordCompletion(db.client, USER, derivative);
    const first = rowFor('derivative').completedAt;
    await mergeAnonProgress(db.client, USER, [entry()]);
    expect(rowFor('derivative').completedAt).toEqual(first);
  });

  it('keeps the earliest first visit, the latest visit, and adds the counts', async () => {
    await recordView(db.client, USER, derivative);
    await mergeAnonProgress(db.client, USER, [
      entry({ firstSeenAt: new Date('2020-01-01T00:00:00Z'), lastSeenAt: new Date('2099-01-01T00:00:00Z'), viewCount: 5 }),
    ]);
    const row = rowFor('derivative');
    expect(row.firstSeenAt.getUTCFullYear()).toBe(2020);
    expect(row.lastSeenAt.getUTCFullYear()).toBe(2099);
    expect(row.viewCount).toBe(6);
  });

  it('merges a whole course', async () => {
    await mergeAnonProgress(db.client, USER, Array.from({ length: 92 }, (_, i) => entry({ lessonSlug: `lesson-${i}` })));
    expect(db.client.select().from(lessonView).all()).toHaveLength(92);
  });
});

describe('getMostRecent + getCompletedLessons', () => {
  it('returns null when user has no progress in a course', async () => {
    expect(await getMostRecent(db.client, USER, 'ml-math')).toBeNull();
  });

  it('returns the most recently viewed lesson for a course', async () => {
    await recordView(db.client, USER, derivative);
    await pause();
    await recordView(db.client, USER, chainRule);
    expect((await getMostRecent(db.client, USER, 'ml-math'))?.lessonSlug).toBe('chain-rule');
  });

  it('lists completed slugs', async () => {
    await recordView(db.client, USER, chainRule);
    await recordCompletion(db.client, USER, derivative);
    expect(await getCompletedLessons(db.client, USER)).toEqual(new Set(['derivative']));
  });
});
