/**
 * Moves what this browser recorded while signed out into the account. Runs on
 * every page while signed in, so it does not matter where someone lands after
 * signing in, and work done offline catches up on its own.
 */
import { clearLocalLessons, readLocalLessons } from './local-progress';
import { LS_KEY } from './storage-keys';

const MAX_LESSONS = 200;

const send = (path: string, body: string) =>
  fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body }).then(
    (res) => res.ok,
    () => false,
  );

async function sync(): Promise<void> {
  const lessons = readLocalLessons()
    .sort((a, b) => Date.parse(b.last_seen_at) - Date.parse(a.last_seen_at))
    .slice(0, MAX_LESSONS);
  if (lessons.length > 0 && (await send('/api/progress/merge', JSON.stringify({ entries: lessons })))) clearLocalLessons();

  try {
    const placement = localStorage.getItem(LS_KEY.placement);
    if (placement && (await send('/api/placement', placement))) localStorage.removeItem(LS_KEY.placement);
  } catch {
    /* storage is blocked, so there is nothing to move */
  }
}

let running: Promise<void> | null = null;
/** Once per page. Only call it for someone who is signed in. */
export const syncToAccount = (): Promise<void> => (running ??= sync());
