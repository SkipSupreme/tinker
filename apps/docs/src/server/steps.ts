import { and, asc, eq, inArray, lte, max, sql } from 'drizzle-orm';
import { isDuplicate, type DB } from './db';
import { retrievability, scheduleNext, seedCard, type FsrsCardState, type FsrsRating } from './fsrs';
import { fsrsCard, stepCheck, stepIdAlias } from './schema';
import { findQuestion, type Question } from './step-manifest';

/**
 * Reviews: what a learner answered, and when each question should come back.
 * fsrs.ts works out the dates. This file stores them and follows questions that
 * were renamed. `now` is there for the tests.
 */

export interface AnswerInput {
  /** The browser makes it up, so that sending an answer twice records it once. */
  id: string;
  stepId: string;
  lessonSlug: string;
  moduleSlug: string;
  /** What was typed, or the picked positions ("1,3"). Empty if they asked to see it. */
  answer: string;
  isCorrect: boolean;
  rating: FsrsRating;
  answeredAt: Date;
  /** They were asked on the review page. */
  review: boolean;
}

type FsrsRow = typeof fsrsCard.$inferSelect;

function readFsrsRow(row: FsrsRow): FsrsCardState {
  return {
    due: row.due,
    stability: row.stability,
    difficulty: row.difficulty,
    elapsedDays: row.elapsedDays,
    scheduledDays: row.scheduledDays,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state as 0 | 1 | 2 | 3,
    lastReview: row.lastReview ?? null,
  };
}

/** Every name a question has had, with the one it has now first. */
export async function namesOf(db: DB, stepId: string): Promise<string[]> {
  const renamed = await db.select({ to: stepIdAlias.newStepId }).from(stepIdAlias).where(eq(stepIdAlias.oldStepId, stepId)).get();
  const current = renamed?.to ?? stepId;
  const old = await db.select({ from: stepIdAlias.oldStepId }).from(stepIdAlias).where(eq(stepIdAlias.newStepId, current));
  return [...new Set([current, ...old.map((a) => a.from)])];
}

/** The card to keep when a renamed question has one under each name. */
const mostUrgentFirst = (a: FsrsRow, b: FsrsRow) =>
  a.due.getTime() - b.due.getTime() || b.reps - a.reps || b.lapses - a.lapses || a.stepId.localeCompare(b.stepId);

/** Nobody does one question more often than this by hand, and every try is kept. */
const MOST_ATTEMPTS = 200;

/** Answers can race when someone has two devices, and a few tries settle any race between people. */
const TRIES = 5;

/**
 * Writes an answer down and works out when the question comes back.
 *
 * Every write goes in one transaction with the attempt's number, which can't be
 * used twice. So if another answer got in first, nothing of this one is written,
 * and it starts again from what is there now.
 */
export async function recordAnswer(db: DB, userId: string, input: AnswerInput, now: Date = new Date()): Promise<void> {
  const id = `${userId}:${input.id}`;
  // Nobody has answered anything tomorrow.
  const at = new Date(Math.min(input.answeredAt.getTime(), now.getTime()));
  const names = await namesOf(db, input.stepId);

  for (let tries = 1; ; tries += 1) {
    const [already, cards, attempts] = await db.batch([
      db.select({ id: stepCheck.id }).from(stepCheck).where(eq(stepCheck.id, id)),
      db.select().from(fsrsCard).where(and(eq(fsrsCard.userId, userId), inArray(fsrsCard.stepId, names))),
      db
        .select({ stepId: stepCheck.stepId, last: max(stepCheck.attemptNo) })
        .from(stepCheck)
        .where(and(eq(stepCheck.userId, userId), inArray(stepCheck.stepId, names)))
        .groupBy(stepCheck.stepId),
    ]);
    if (already.length > 0) return;

    const [card, ...copies] = cards.sort(mostUrgentFirst);
    const stepId = card?.stepId ?? names[0];
    const last = attempts.find((a) => a.stepId === stepId)?.last ?? 0;
    if (last >= MOST_ATTEMPTS) return;
    // It waited in a browser while a later answer came in from somewhere else.
    const late = !!card?.lastReview && at < card.lastReview;
    // The page was open for a while, and they have reviewed this on another device since.
    const reviewed = input.review && !!card && at < card.due;

    const attempt = db.insert(stepCheck).values({
      id,
      userId,
      lessonSlug: input.lessonSlug,
      stepId,
      answerJson: JSON.stringify(input.review ? { answer: input.answer, context: 'review' } : { answer: input.answer }),
      isCorrect: input.isCorrect,
      rating: input.rating,
      attemptNo: last + 1,
      createdAt: at,
    });
    try {
      if (late || reviewed) await attempt;
      else {
        const { card: next } = scheduleNext(card ? readFsrsRow(card) : seedCard(at), input.rating, at);
        await db.batch([
          attempt,
          db
            .insert(fsrsCard)
            .values({ userId, stepId, lessonSlug: input.lessonSlug, moduleSlug: input.moduleSlug, knowledgeType: null, ...next })
            .onConflictDoUpdate({ target: [fsrsCard.userId, fsrsCard.stepId], set: next }),
          db.delete(fsrsCard).where(and(eq(fsrsCard.userId, userId), inArray(fsrsCard.stepId, copies.map((c) => c.stepId)))),
        ]);
      }
      return;
    } catch (e) {
      if (tries === TRIES || !isDuplicate(e)) throw e;
    }
  }
}

/** A learner's cards, under the names their questions have now. */
const currentName = sql<string>`coalesce(${stepIdAlias.newStepId}, ${fsrsCard.stepId})`;

/** What the learner can review now, the most overdue first. Skips questions that have left the course. */
export async function getDueQuestions(db: DB, userId: string, now: Date = new Date()): Promise<(Question & { stepId: string })[]> {
  const cards = await db
    .select({ stepId: currentName })
    .from(fsrsCard)
    .leftJoin(stepIdAlias, eq(stepIdAlias.oldStepId, fsrsCard.stepId))
    .where(and(eq(fsrsCard.userId, userId), lte(fsrsCard.due, now)))
    .orderBy(asc(fsrsCard.due));
  // A renamed question can have a card under each name. Answering it merges them.
  return [...new Set(cards.map((c) => c.stepId))].flatMap((stepId) => {
    const question = findQuestion(stepId);
    return question ? [{ stepId, ...question }] : [];
  });
}

/** Someone knows an answer if they have at least this chance of remembering it, which is also what a review aims for. */
const KNOWN = 0.9;

/** How many answers they would probably remember if we asked them now. SQLite can't work that out, so it reads all their cards. */
export async function countRetainedSkills(db: DB, userId: string, now: Date = new Date()): Promise<number> {
  const cards = await db
    .select({ stepId: currentName, card: fsrsCard })
    .from(fsrsCard)
    .leftJoin(stepIdAlias, eq(stepIdAlias.oldStepId, fsrsCard.stepId))
    .where(eq(fsrsCard.userId, userId));
  const known = cards.filter(({ stepId, card }) => findQuestion(stepId) && retrievability(readFsrsRow(card), now) >= KNOWN);
  return new Set(known.map((c) => c.stepId)).size;
}
