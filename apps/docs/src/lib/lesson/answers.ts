/**
 * Sends answers to the review schedule. One that can't go yet waits in this
 * browser, because losing it would quietly drop that question from the
 * learner's reviews.
 */
import { getSessionUser } from '../auth-state';
import { post } from '../post';
import { parseStored, readStored, store } from '../storage';

export type Rating = 'again' | 'hard' | 'good' | 'easy';

export interface Answer {
  step_id: string;
  /** What was typed, or the picked positions ("1,3"). Empty if they asked to see it. */
  answer: string;
  rating: Rating;
}
/**
 * Tagged with its owner, so it is never sent from someone else's account. Null
 * until somebody signs in: whoever is first gets what was answered before that.
 */
type Unsent = Answer & { user_id: string | null };

const KEY = 'tinker:fsrs-seed-retry:v1';
/** More than the course has questions. */
const MAX_UNSENT = 500;

function readUnsent(): Unsent[] {
  const rows = parseStored(readStored(KEY));
  return Array.isArray(rows) ? rows.filter((r): r is Unsent => typeof r?.step_id === 'string' && (r.user_id === null || typeof r.user_id === 'string')) : [];
}

const sameQuestion = (r: Unsent) => `${r.user_id} ${r.step_id}`;

function writeUnsent(rows: Unsent[]): void {
  // A newer answer to the same question replaces the older one.
  const latest = new Map(rows.map((r) => [sameQuestion(r), r]));
  store(KEY, JSON.stringify([...latest.values()].slice(-MAX_UNSENT)));
}

const send = ({ step_id, answer, rating }: Answer) => post('/api/steps/answer', { step_id, answer, rating });

export async function saveAnswer(answer: Answer): Promise<void> {
  const user = await getSessionUser();
  if (user && (await send(answer)) !== 'try-later') return;
  writeUnsent([...readUnsent(), { ...answer, user_id: user?.id ?? null }]);
}

async function sendAll(): Promise<void> {
  if (readUnsent().length === 0) return;
  const user = await getSessionUser();
  if (!user) return;
  writeUnsent(readUnsent().map((r) => ({ ...r, user_id: r.user_id ?? user.id })));
  for (const row of readUnsent().filter((r) => r.user_id === user.id)) {
    if ((await send(row)) === 'try-later') return;
    writeUnsent(readUnsent().filter((r) => sameQuestion(r) !== sameQuestion(row)));
  }
}

let sending: Promise<void> | null = null;
/** Never twice at once, or an answer would count as two reviews. */
export const sendUnsentAnswers = (): Promise<void> => (sending ??= sendAll().finally(() => (sending = null)));
