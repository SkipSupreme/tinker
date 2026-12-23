/**
 * Who is signed in. Lessons are built ahead of time, so the page has to ask. The
 * server checks again on every request, so nothing here protects anything.
 *
 * Not getting an answer is not the same as being signed out. It asks again until
 * somebody can say, and until then the page shows what this browser remembers.
 */
import { anotherChance } from './another-chance';
import { readStored, store } from './storage';
import { LS_KEY } from './storage-keys';
import { adopt, forget, forgetSent } from './work';

export interface SessionUser {
  id: string;
  email: string;
  name?: string | null;
  image?: string | null;
  role?: string;
}

/** Undefined until the server has said. */
let known: SessionUser | null | undefined;
const listeners = new Set<(user: SessionUser | null) => void>();
/** Counts the questions, so that a slow answer to an old one can't undo a newer one. */
let asked = 0;
let settled = 0;

/** Everything about who is signed in here, apart from telling this page. */
function remember(user: SessionUser | null): void {
  const before = readStored(LS_KEY.signedIn);
  if (before !== null && before !== user?.id) forgetSent(before);
  store(LS_KEY.signedIn, user?.id ?? null);
  if (user) adopt(user.id);
  // Base.astro sets this before the first paint, so "Sign in" doesn't flash up on every page.
  document.documentElement.classList.toggle('signed-in', user !== null);
  known = user;
}
function settle(user: SessionUser | null): void {
  const isNews = known === undefined || known?.id !== user?.id;
  remember(user);
  if (isNews) for (const fn of [...listeners]) fn(user);
}

/** Asks once. Undefined means that nobody could say. */
export async function checkSession(): Promise<SessionUser | null | undefined> {
  const mine = (asked += 1);
  try {
    const res = await fetch('/api/auth/get-session', { credentials: 'same-origin' });
    if (!res.ok) return undefined;
    // Better Auth says `null` when nobody is signed in.
    const user = ((await res.json()) as { user?: SessionUser } | null)?.user ?? null;
    if (mine < settled) return known;
    settled = mine;
    settle(user);
    return user;
  } catch {
    return undefined;
  }
}

let first: Promise<SessionUser | null> | null = null;
/** Whoever is signed in, or null. Waits until the server has said, however long the connection is gone. */
export async function getSessionUser(): Promise<SessionUser | null> {
  if (known !== undefined) return known;
  return (first ??= (async () => {
    for (let wait = 4_000; ; wait = Math.min(wait * 2, 240_000)) {
      await checkSession();
      if (known !== undefined) return known;
      await anotherChance(wait);
    }
  })());
}
export const isAuthed = async (): Promise<boolean> => (await getSessionUser()) !== null;

/** Calls `fn` with whoever is signed in once the server has said, and again when it is somebody else. */
export function onSession(fn: (user: SessionUser | null) => void): () => void {
  listeners.add(fn);
  if (known !== undefined) fn(known);
  else void getSessionUser();
  return () => void listeners.delete(fn);
}

/**
 * For right after signing out, or after deleting an account. The page goes to the front
 * page next, so nothing on it hears about this. Some of it would reload the page.
 */
export function signedOut(deleted?: string): void {
  if (deleted !== undefined) forget(deleted);
  settled = asked += 1;
  remember(null);
}

// Somebody signed in or out in another tab, or came back to a page from before they did.
if (typeof document !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === LS_KEY.signedIn || e.key === null) void checkSession();
  });
  window.addEventListener('pageshow', (e) => e.persisted && void checkSession());
}
