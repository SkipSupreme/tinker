/**
 * Moves what this browser recorded while signed out into the account. Runs on
 * every page while signed in, so it does not matter where someone lands after
 * signing in, and work done offline catches up on its own.
 */
import { isAuthed } from './auth-state';
import { sendUnsentAnswers } from './lesson/answers';
import { dropLocalLessons, readLocalLessons } from './local-progress';
import { post } from './post';
import { parseStored, readStored, store } from './storage';
import { LS_KEY } from './storage-keys';

/** As many as the server takes at once. */
const MAX_LESSONS = 200;

async function sendPlacement(placement: unknown): Promise<void> {
  // What the server refuses now, it always will.
  if ((await post('/api/placement', placement)) !== 'try-later') store(LS_KEY.placement, null);
}

/** Keeps where the quiz placed someone, and puts it in their account if they have one. */
export async function savePlacement(placement: object): Promise<void> {
  store(LS_KEY.placement, JSON.stringify(placement));
  if (await isAuthed()) await sendPlacement(placement);
}

export async function sync(): Promise<void> {
  const lessons = readLocalLessons()
    .sort((a, b) => Date.parse(b.last_seen_at) - Date.parse(a.last_seen_at))
    .slice(0, MAX_LESSONS);
  if (lessons.length > 0 && (await post('/api/progress/merge', { entries: lessons })) === 'sent') dropLocalLessons(lessons);
  const placement = readStored(LS_KEY.placement);
  if (placement) await sendPlacement(parseStored(placement));
  // There can be hundreds of these, and nothing on the page waits for them.
  void sendUnsentAnswers();
}

let running: Promise<void> | null = null;
/** Once per page. Only call it for someone who is signed in. */
export const syncToAccount = (): Promise<void> => (running ??= sync());
