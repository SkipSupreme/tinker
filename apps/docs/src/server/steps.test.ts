import { and, asc, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeTestDb, type TestDb } from '../../tests/support/d1';
import questions from '../generated/step-prompts.json';
import { fsrsCard, stepCheck, stepIdAlias, user as userTbl } from './schema';
import { countRetainedSkills, getDueQuestions, recordAnswer, type AnswerInput } from './steps';

const NOW = new Date('2026-01-01T00:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(NOW.getTime() + days * DAY);

const [USER, OTHER] = ['u-steps', 'u-other-steps'];
const STEP = 'a-fraction-is-one-number#reduce-18-over-24';
const LESSON = 'a-fraction-is-one-number';
const IDS = Object.keys(questions);

let db: TestDb;
beforeEach(async () => {
  db = makeTestDb();
  await db.client.insert(userTbl).values([USER, OTHER].map((id) => ({ id, email: `${id}@b.co`, createdAt: NOW, updatedAt: NOW })));
});
afterEach(() => db.close());

/** Records an answer when it is given, unless `now` says that it arrived later. */
const record = (over: Partial<AnswerInput> = {}, { user = USER, now = over.answeredAt ?? NOW } = {}) =>
  recordAnswer(
    db.client,
    user,
    { id: crypto.randomUUID(), stepId: STEP, lessonSlug: LESSON, moduleSlug: 'm1', answer: '3/4', isCorrect: true, rating: 'good', answeredAt: NOW, review: false, ...over },
    now,
  );
const cardOf = (stepId = STEP, user = USER) =>
  db.client.select().from(fsrsCard).where(and(eq(fsrsCard.userId, user), eq(fsrsCard.stepId, stepId))).get();
const attempts = () => db.client.select().from(stepCheck).orderBy(asc(stepCheck.attemptNo));

async function addCard(stepId: string, due: Date, reps = 1): Promise<void> {
  await db.client.insert(fsrsCard).values({
    userId: USER, stepId, lessonSlug: LESSON, moduleSlug: 'm1', due, stability: 1, difficulty: 5, scheduledDays: 1, reps, state: 2, lastReview: new Date(due.getTime() - DAY),
  });
}

describe('recordAnswer', () => {
  it('writes the first answer down and gives the question a date', async () => {
    await record();
    expect(await cardOf()).toMatchObject({ lessonSlug: LESSON, moduleSlug: 'm1', reps: 1, lastReview: NOW });
    expect(await attempts()).toMatchObject([{ attemptNo: 1, isCorrect: true, rating: 'good', answerJson: '{"answer":"3/4"}', createdAt: NOW }]);
  });

  it('moves the date again with the next one', async () => {
    await record({ rating: 'again', isCorrect: false });
    await record({ answeredAt: inDays(1) });
    expect(await cardOf()).toMatchObject({ reps: 2, lastReview: inDays(1) });
    expect((await attempts()).map((a) => a.attemptNo)).toEqual([1, 2]);
  });

  it('waits longer the better they knew it', async () => {
    const due: number[] = [];
    for (const rating of ['again', 'hard', 'good', 'easy'] as const) {
      await record({ stepId: `l#${rating}`, rating });
      due.push((await cardOf(`l#${rating}`))!.due.getTime());
    }
    expect(due).toEqual([...due].sort((a, b) => a - b));
    expect(new Set(due).size).toBe(4);
  });

  it('stops writing tries down when there are more than anybody makes by hand', async () => {
    await record();
    const [first] = await attempts();
    db.sqlite.prepare("update step_check set attempt_no = 200 where id = ?").run(first.id);
    await record({ answeredAt: inDays(1) });
    expect(await attempts()).toHaveLength(1);
    expect(await cardOf()).toMatchObject({ reps: 1 });
    await record({}, { user: OTHER });
    expect(await attempts()).toHaveLength(2);
  });

  it('keeps every learner apart', async () => {
    await record();
    await record({}, { user: OTHER });
    expect([(await cardOf())!.reps, (await cardOf(STEP, OTHER))!.reps]).toEqual([1, 1]);
  });

  it('counts an answer once, however often it is sent', async () => {
    await record({ id: 'one-and-only' });
    await record({ id: 'one-and-only' });
    // Two tabs with the same queue.
    await Promise.all([record({ id: 'another-one' }), record({ id: 'another-one' })]);
    expect(await attempts()).toHaveLength(2);
    expect((await cardOf())!.reps).toBe(2);
    // An id is the browser's own idea, so somebody else may have had it too.
    await record({ id: 'one-and-only' }, { user: OTHER });
    expect(await attempts()).toHaveLength(3);
  });

  it('counts both of two answers that arrive together', async () => {
    await Promise.all([record(), record(), record()]);
    expect((await attempts()).map((a) => a.attemptNo)).toEqual([1, 2, 3]);
    expect((await cardOf())!.reps).toBe(3);
  });

  it('moves the date once when a question is reviewed on two devices', async () => {
    await addCard(STEP, inDays(-1));
    await Promise.all([record({ review: true }), record({ review: true, rating: 'again' })]);
    expect(await attempts()).toHaveLength(2);
    const { reps, due } = (await cardOf())!;
    expect(reps).toBe(2);
    // The second device had the page open for another hour.
    await record({ review: true, rating: 'again', answeredAt: new Date(NOW.getTime() + 3_600_000) });
    expect(await cardOf()).toMatchObject({ reps, due });
  });

  it('goes by when they answered, not by when it arrived', async () => {
    await record({ rating: 'again', isCorrect: false }, { now: inDays(7) });
    const card = (await cardOf())!;
    expect(card.lastReview).toEqual(NOW);
    expect(card.due.getTime()).toBeLessThan(inDays(7).getTime());
  });

  it('writes a late answer down without undoing a newer one', async () => {
    await record({ answeredAt: inDays(3) });
    const before = await cardOf();
    await record({ rating: 'again', isCorrect: false, answeredAt: NOW }, { now: inDays(4) });
    expect(await cardOf()).toEqual(before);
    expect(await attempts()).toHaveLength(2);
  });

  it('does not believe a clock that is ahead', async () => {
    await record({ answeredAt: inDays(400) }, { now: NOW });
    expect((await cardOf())!.lastReview).toEqual(NOW);
  });

  it('writes all of it or nothing, so trying again is safe', async () => {
    db.sqlite.exec("create trigger broken before insert on fsrs_card begin select raise(abort, 'disk trouble'); end");
    await expect(record({ id: 'try-again' })).rejects.toThrow();
    expect(await attempts()).toEqual([]);
    db.sqlite.exec('drop trigger broken');
    await record({ id: 'try-again' });
    expect(await attempts()).toHaveLength(1);
    expect((await cardOf())!.reps).toBe(1);
  });

  it('keeps a right answer right when they ask to see it again soon', async () => {
    await addCard(STEP, inDays(-1));
    await record({ review: true, rating: 'again' });
    expect(await attempts()).toMatchObject([{ isCorrect: true, rating: 'again', answerJson: '{"answer":"3/4","context":"review"}' }]);
  });

  it('knows a renamed question by its old card', async () => {
    await addCard('old#name', inDays(-1), 4);
    await db.client.insert(stepIdAlias).values({ oldStepId: 'old#name', newStepId: 'new#name', renamedAt: NOW });
    await record({ stepId: 'new#name', review: true });
    expect(await cardOf('old#name')).toMatchObject({ reps: 5 });
    expect(await cardOf('new#name')).toBeUndefined();
  });

  it('makes one card of two when a renamed question has both', async () => {
    await addCard('old#name', inDays(-3), 8);
    await addCard('new#name', inDays(-2), 1);
    await db.client.insert(stepIdAlias).values({ oldStepId: 'old#name', newStepId: 'new#name', renamedAt: NOW });
    await record({ stepId: 'new#name', review: true });
    expect(await cardOf('old#name')).toMatchObject({ reps: 9 });
    expect(await cardOf('new#name')).toBeUndefined();
  });
});

describe('getDueQuestions', () => {
  const due = async (now = NOW) => (await getDueQuestions(db.client, USER, now)).map((q) => q.stepId);

  it('gives what is due, oldest first', async () => {
    await addCard(IDS[0], inDays(-1));
    await addCard(IDS[1], inDays(-2));
    await addCard(IDS[2], inDays(3));
    expect(await due()).toEqual([IDS[1], IDS[0]]);
    expect(await due(inDays(4))).toEqual([IDS[1], IDS[0], IDS[2]]);
  });

  it('brings the question along', async () => {
    await addCard(STEP, inDays(-1));
    expect(await getDueQuestions(db.client, USER, NOW)).toMatchObject([{ stepId: STEP, lessonSlug: LESSON, promptHTML: expect.any(String) }]);
  });

  // Everything answered before making an account arrives in one go.
  it('gives a whole course at once', async () => {
    for (const [i, id] of IDS.slice(0, 250).entries()) await addCard(id, inDays(-i - 1));
    expect(await due()).toHaveLength(250);
  });

  it('knows a question by its new name, and gives it once', async () => {
    const another = IDS.find((id) => id !== STEP)!;
    await db.client.insert(stepIdAlias).values({ oldStepId: 'old-lesson#old-step', newStepId: STEP, renamedAt: NOW });
    await addCard('old-lesson#old-step', inDays(-3), 2);
    await addCard(STEP, inDays(-2), 1);
    await addCard(another, inDays(-1));
    expect(await due()).toEqual([STEP, another]);
  });

  it('leaves out questions that are no longer in the course', async () => {
    for (let i = 0; i < 60; i++) await addCard(`gone#${i}`, inDays(i - 100));
    await addCard(STEP, inDays(-1));
    expect(await due()).toEqual([STEP]);
  });
});

describe('countRetainedSkills', () => {
  it('counts each question in the course once, if they would probably still know it', async () => {
    const [known, renamed, forgotten] = IDS;
    await addCard(known, inDays(1));
    await addCard(forgotten, inDays(-300));
    await addCard('gone#from-the-course', inDays(1));
    // One question with a card under both of its names.
    await addCard(renamed, inDays(1));
    await addCard('old#name', inDays(1));
    await db.client.insert(stepIdAlias).values({ oldStepId: 'old#name', newStepId: renamed, renamedAt: NOW });
    expect(await countRetainedSkills(db.client, USER, NOW)).toBe(2);
  });
});
