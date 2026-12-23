/**
 * localStorage keys used by Tinker. Centralized so a future rename can't
 * slip through grep.
 *
 * These values are stable user data: never change a string here without
 * shipping a migration that copies the old key forward.
 */
export const LS_KEY = {
  soundMuted: 'tinker:sound-muted',
  /** Lessons seen and finished in this browser. See local-progress.ts. */
  progress: 'tinker:progress:v1',
  /** Set while someone is signed in here. See auth-state.ts. */
  signedIn: 'tinker:signed-in',
  /** Where the quiz placed someone without an account. sync.ts moves it into
   *  the account later. Holds what /api/placement takes. */
  placement: 'tinker:placement',
} as const;

/** What every key about one lesson starts with. */
export const LESSON_KEYS = 'tinker:lesson:';
export const lessonUnlockedKey = (slug: string) => `${LESSON_KEYS}${slug}:unlocked`;
export const lessonCompletedKey = (slug: string) => `${LESSON_KEYS}${slug}:completed`;
