/**
 * Sends answers to the review schedule. A failed request is kept in this
 * browser and sent on the next lesson, because losing one would quietly drop
 * that question from the learner's reviews.
 */
import { getSessionUser } from '../auth-state';

export type Rating = 'again' | 'hard' | 'good' | 'easy';

export interface Answer {
  step_id: string;
  /** What was typed, or the picked positions ("1,3"). Empty if they asked to see it. */
  answer: string;
  rating: Rating;
}
/** Tagged with its owner, so it is never sent from someone else's account. */
type Unsent = Answer & { user_id: string };

const KEY = 'tinker:fsrs-seed-retry:v1';
const MAX_UNSENT = 200;

function readUnsent(): Unsent[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(rows) ? rows.filter((r): r is Unsent => typeof r?.user_id === 'string' && typeof r?.step_id === 'string') : [];
  } catch {
    return [];
  }
}

function writeUnsent(rows: Unsent[]): void {
  // A newer answer to the same question replaces the older one.
  const latest = new Map(rows.map((r) => [`${r.user_id} ${r.step_id}`, r]));
  try {
    localStorage.setItem(KEY, JSON.stringify([...latest.values()].slice(-MAX_UNSENT)));
  } catch {
    /* storage is blocked or full */
  }
}

export type Outcome = 'sent' | 'try-later' | 'give-up';

/** POSTs JSON and says whether it is worth sending again. */
export async function post(path: string, body: unknown): Promise<Outcome> {
  try {
    const res = await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      // The learner may already be on the way to the next page.
      keepalive: true,
    });
    if (res.ok) return 'sent';
    if ([401, 408, 429].includes(res.status) || res.status >= 500) return 'try-later';
    console.warn(`[lesson] ${path} refused the request`, res.status);
    return 'give-up';
  } catch {
    return 'try-later';
  }
}

const send = ({ step_id, answer, rating }: Answer) => post('/api/steps/answer', { step_id, answer, rating });

export async function saveAnswer(answer: Answer): Promise<void> {
  const user = await getSessionUser();
  if (!user) return;
  if ((await send(answer)) === 'try-later') writeUnsent([...readUnsent(), { ...answer, user_id: user.id }]);
}

export async function sendUnsentAnswers(): Promise<void> {
  if (readUnsent().length === 0) return;
  const user = await getSessionUser();
  if (!user) return;
  for (const row of readUnsent().filter((r) => r.user_id === user.id)) {
    if ((await send(row)) === 'try-later') return;
    writeUnsent(readUnsent().filter((r) => !(r.user_id === row.user_id && r.step_id === row.step_id)));
  }
}
