import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { makeTestDb, type TestDb } from '../../tests/support/d1';
import questions from '../generated/step-prompts.json';
import { user as userTbl, fsrsCard, stepCheck, stepIdAlias } from './schema';
import {
  FsrsCardNotFoundError,
  getDueQuestions,
  gradeReviewCard,
  recordStepAttempt,
} from './steps';

const NOW = new Date('2026-01-01T00:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

let db: TestDb;
const USER = 'u-steps';
const OTHER = 'u-other-steps';
const STEP = 'a-fraction-is-one-number#reduce-18-over-24';
const LESSON = 'a-fraction-is-one-number';
const MODULE = 'fractions';
const IDS = Object.keys(questions);

async function insertFsrsCard(stepId: string, due: Date, reps = 1): Promise<void> {
  await db.client.insert(fsrsCard).values({
    userId: USER,
    stepId,
    lessonSlug: LESSON,
    moduleSlug: MODULE,
    knowledgeType: null,
    due,
    stability: 1,
    difficulty: 5,
    elapsedDays: 0,
    scheduledDays: 1,
    reps,
    lapses: 0,
    state: 2,
    lastReview: NOW,
  });
}

beforeEach(async () => {
  db = makeTestDb();
  const now = new Date();
  await db.client.insert(userTbl).values([
    {
      id: USER,
      email: 'a@b.co',
      emailVerified: true,
      role: 'user',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: OTHER,
      email: 'c@d.co',
      emailVerified: true,
      role: 'user',
      createdAt: now,
      updatedAt: now,
    },
  ]);
});

afterEach(() => db.close());

describe('recordStepAttempt', () => {
  it('seeds a new fsrs_card on first attempt (attemptNo=1)', async () => {
    const r = await recordStepAttempt(
      db.client,
      USER,
      {
        stepId: STEP,
        lessonSlug: LESSON,
        moduleSlug: MODULE,
        answer: '3/4',
        isCorrect: true,
      },
      NOW,
    );

    expect(r.attemptNo).toBe(1);
    expect(r.stepId).toBe(STEP);
    expect(r.rating).toBe('good');

    const cards = await db.client
      .select()
      .from(fsrsCard)
      .where(and(eq(fsrsCard.userId, USER), eq(fsrsCard.stepId, STEP)));
    expect(cards).toHaveLength(1);
    expect(cards[0].moduleSlug).toBe(MODULE);
    expect(cards[0].lessonSlug).toBe(LESSON);
    expect(cards[0].reps).toBeGreaterThan(0);

    const checks = await db.client
      .select()
      .from(stepCheck)
      .where(and(eq(stepCheck.userId, USER), eq(stepCheck.stepId, STEP)));
    expect(checks).toHaveLength(1);
    expect(checks[0].attemptNo).toBe(1);
    expect(checks[0].rating).toBe('good');
    expect(JSON.parse(checks[0].answerJson)).toEqual({ answer: '3/4' });
  });

  it('reuses the existing fsrs_card on a second attempt for the same (user, step)', async () => {
    await recordStepAttempt(
      db.client,
      USER,
      {
        stepId: STEP,
        lessonSlug: LESSON,
        moduleSlug: MODULE,
        answer: 'wrong',
        isCorrect: false,
      },
      NOW,
    );
    const second = await recordStepAttempt(
      db.client,
      USER,
      {
        stepId: STEP,
        lessonSlug: LESSON,
        moduleSlug: MODULE,
        answer: '3/4',
        isCorrect: true,
      },
      new Date(NOW.getTime() + DAY_MS),
    );

    expect(second.attemptNo).toBe(2);

    const cards = await db.client
      .select()
      .from(fsrsCard)
      .where(and(eq(fsrsCard.userId, USER), eq(fsrsCard.stepId, STEP)));
    expect(cards).toHaveLength(1);
    // Two reviews recorded on the same card.
    expect(cards[0].reps).toBeGreaterThanOrEqual(2);

    const checks = await db.client
      .select()
      .from(stepCheck)
      .where(and(eq(stepCheck.userId, USER), eq(stepCheck.stepId, STEP)));
    expect(checks).toHaveLength(2);
    const attemptNos = checks.map((c) => c.attemptNo).sort();
    expect(attemptNos).toEqual([1, 2]);
  });

  it("defaults rating to 'good' when isCorrect and no explicit rating", async () => {
    const r = await recordStepAttempt(
      db.client,
      USER,
      {
        stepId: STEP,
        lessonSlug: LESSON,
        moduleSlug: MODULE,
        answer: '3/4',
        isCorrect: true,
      },
      NOW,
    );
    expect(r.rating).toBe('good');
  });

  it("defaults rating to 'again' when !isCorrect and no explicit rating", async () => {
    const r = await recordStepAttempt(
      db.client,
      USER,
      {
        stepId: STEP,
        lessonSlug: LESSON,
        moduleSlug: MODULE,
        answer: 'wrong',
        isCorrect: false,
      },
      NOW,
    );
    expect(r.rating).toBe('again');
  });

  it('rating advances the due date: easy > good > hard > again', async () => {
    // Distinct stepId per rating so each starts from a fresh card. One
    // user is enough.
    const results: Record<string, Date> = {};
    for (const rating of ['again', 'hard', 'good', 'easy'] as const) {
      const r = await recordStepAttempt(
        db.client,
        USER,
        {
          stepId: `step-${rating}`,
          lessonSlug: LESSON,
          moduleSlug: MODULE,
          answer: 'x',
          isCorrect: rating !== 'again',
          rating,
        },
        NOW,
      );
      results[rating] = r.due;
    }
    expect(results.again.getTime()).toBeLessThan(results.hard.getTime());
    expect(results.hard.getTime()).toBeLessThan(results.good.getTime());
    expect(results.good.getTime()).toBeLessThan(results.easy.getTime());
  });

  it('isolates fsrs_card rows per user for the same stepId', async () => {
    await recordStepAttempt(
      db.client,
      USER,
      {
        stepId: STEP,
        lessonSlug: LESSON,
        moduleSlug: MODULE,
        answer: '3/4',
        isCorrect: true,
      },
      NOW,
    );
    await recordStepAttempt(
      db.client,
      OTHER,
      {
        stepId: STEP,
        lessonSlug: LESSON,
        moduleSlug: MODULE,
        answer: '3/4',
        isCorrect: true,
      },
      NOW,
    );

    const userCards = await db.client
      .select()
      .from(fsrsCard)
      .where(and(eq(fsrsCard.userId, USER), eq(fsrsCard.stepId, STEP)));
    const otherCards = await db.client
      .select()
      .from(fsrsCard)
      .where(and(eq(fsrsCard.userId, OTHER), eq(fsrsCard.stepId, STEP)));
    expect(userCards).toHaveLength(1);
    expect(otherCards).toHaveLength(1);
  });
});

describe('gradeReviewCard', () => {
  it('throws FsrsCardNotFoundError when no card exists for (user, step)', async () => {
    await expect(
      gradeReviewCard(db.client, USER, 'nonexistent#step', 'good', NOW),
    ).rejects.toBeInstanceOf(FsrsCardNotFoundError);
  });

  it('updates the existing card and inserts a review-context step_check row', async () => {
    // Seed a card via the lesson flow first.
    await recordStepAttempt(
      db.client,
      USER,
      {
        stepId: STEP,
        lessonSlug: LESSON,
        moduleSlug: MODULE,
        answer: '3/4',
        isCorrect: true,
      },
      NOW,
    );

    const before = db.client
      .select()
      .from(fsrsCard)
      .where(and(eq(fsrsCard.userId, USER), eq(fsrsCard.stepId, STEP)))
      .get();
    expect(before).toBeTruthy();

    const reviewTime = new Date(NOW.getTime() + 10 * DAY_MS);
    const r = await gradeReviewCard(db.client, USER, STEP, 'good', reviewTime);

    expect(r.stepId).toBe(STEP);
    expect(r.due.getTime()).toBeGreaterThan(reviewTime.getTime());

    const after = db.client
      .select()
      .from(fsrsCard)
      .where(and(eq(fsrsCard.userId, USER), eq(fsrsCard.stepId, STEP)))
      .get();
    expect(after!.reps).toBeGreaterThan(before!.reps);

    const checks = await db.client
      .select()
      .from(stepCheck)
      .where(and(eq(stepCheck.userId, USER), eq(stepCheck.stepId, STEP)));
    // First row from the lesson submit + second from the review grade.
    expect(checks).toHaveLength(2);
    const reviewRow = checks.find((c) => c.attemptNo === 2);
    expect(reviewRow).toBeTruthy();
    expect(reviewRow!.answerJson).toBe('{"context":"review"}');
    expect(reviewRow!.rating).toBe('good');
    expect(reviewRow!.isCorrect).toBe(true);
  });

  it("records isCorrect=false on a 'again' grade", async () => {
    await recordStepAttempt(
      db.client,
      USER,
      {
        stepId: STEP,
        lessonSlug: LESSON,
        moduleSlug: MODULE,
        answer: '3/4',
        isCorrect: true,
      },
      NOW,
    );
    await gradeReviewCard(db.client, USER, STEP, 'again', new Date(NOW.getTime() + 10 * DAY_MS));
    const checks = await db.client
      .select()
      .from(stepCheck)
      .where(and(eq(stepCheck.userId, USER), eq(stepCheck.stepId, STEP)));
    const reviewRow = checks.find((c) => c.attemptNo === 2)!;
    expect(reviewRow.isCorrect).toBe(false);
    expect(reviewRow.rating).toBe('again');
  });

  it('accepts a canonical step id when the stored card uses an old alias', async () => {
    const oldStepId = 'old-lesson#old-step';
    const newStepId = 'new-lesson#new-step';
    await db.client.insert(stepIdAlias).values({
      oldStepId,
      newStepId,
      renamedAt: NOW,
    });
    await recordStepAttempt(
      db.client,
      USER,
      {
        stepId: oldStepId,
        lessonSlug: LESSON,
        moduleSlug: MODULE,
        answer: '3/4',
        isCorrect: true,
      },
      NOW,
    );

    const r = await gradeReviewCard(
      db.client,
      USER,
      newStepId,
      'good',
      new Date(NOW.getTime() + 10 * DAY_MS),
    );
    expect(r.stepId).toBe(newStepId);

    const checks = await db.client
      .select()
      .from(stepCheck)
      .where(and(eq(stepCheck.userId, USER), eq(stepCheck.stepId, oldStepId)));
    expect(checks).toHaveLength(2);
    const reviewRow = checks.find((c) => c.attemptNo === 2);
    expect(reviewRow?.rating).toBe('good');
  });

  it('grades the older of two cards for a renamed question, and drops the other', async () => {
    const oldStepId = 'old-lesson#duplicate-step';
    const newStepId = 'new-lesson#duplicate-step';

    await insertFsrsCard(oldStepId, new Date(NOW.getTime() - 3 * DAY_MS), 8);
    await insertFsrsCard(newStepId, new Date(NOW.getTime() - 2 * DAY_MS), 1);
    await db.client.insert(stepIdAlias).values({
      oldStepId,
      newStepId,
      renamedAt: NOW,
    });

    const beforeOld = db.client
      .select()
      .from(fsrsCard)
      .where(and(eq(fsrsCard.userId, USER), eq(fsrsCard.stepId, oldStepId)))
      .get();
    expect(beforeOld).toBeTruthy();

    const graded = await gradeReviewCard(db.client, USER, newStepId, 'good', NOW);
    expect(graded.stepId).toBe(newStepId);

    const oldRows = await db.client
      .select()
      .from(fsrsCard)
      .where(and(eq(fsrsCard.userId, USER), eq(fsrsCard.stepId, oldStepId)));
    const newRows = await db.client
      .select()
      .from(fsrsCard)
      .where(and(eq(fsrsCard.userId, USER), eq(fsrsCard.stepId, newStepId)));

    expect(oldRows).toHaveLength(1);
    expect(oldRows[0].reps).toBeGreaterThan(beforeOld!.reps);
    expect(newRows).toHaveLength(0);
  });
});

describe('getDueQuestions', () => {
  const ago = (days: number) => new Date(NOW.getTime() - days * DAY_MS);
  const due = async (now = NOW) => (await getDueQuestions(db.client, USER, now)).map((q) => q.stepId);

  it('gives what is due, oldest first', async () => {
    await insertFsrsCard(IDS[0], ago(1));
    await insertFsrsCard(IDS[1], ago(2));
    await insertFsrsCard(IDS[2], ago(-3));
    expect(await due()).toEqual([IDS[1], IDS[0]]);
    expect(await due(ago(-4))).toEqual([IDS[1], IDS[0], IDS[2]]);
  });

  it('brings the question along', async () => {
    await insertFsrsCard(STEP, ago(1));
    expect(await getDueQuestions(db.client, USER, NOW)).toMatchObject([{ stepId: STEP, lessonSlug: LESSON, promptHTML: expect.any(String) }]);
  });

  // Everything answered before making an account arrives in one go.
  it('gives a whole course at once', async () => {
    for (const [i, id] of IDS.slice(0, 250).entries()) await insertFsrsCard(id, ago(i + 1));
    expect(await due()).toHaveLength(250);
  });

  it('knows a question by its new name, and gives it once', async () => {
    await db.client.insert(stepIdAlias).values({ oldStepId: 'old-lesson#old-step', newStepId: STEP, renamedAt: NOW });
    await insertFsrsCard('old-lesson#old-step', ago(3), 2);
    await insertFsrsCard(STEP, ago(2), 1);
    await insertFsrsCard(IDS.find((id) => id !== STEP)!, ago(1));
    expect(await due()).toEqual([STEP, IDS.find((id) => id !== STEP)]);
  });

  it('leaves out questions that are no longer in the course', async () => {
    for (let i = 0; i < 60; i++) await insertFsrsCard(`gone#${i}`, ago(100 - i));
    await insertFsrsCard(STEP, ago(1));
    expect(await due()).toEqual([STEP]);
  });
});
