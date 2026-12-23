/**
 * What Tinker keeps in localStorage. lib/work.ts has the learner's own work, under
 * keys of its own. A name can't change without a way to read the old one, because
 * people have these in their browsers.
 */
export const LS_KEY = {
  soundMuted: 'tinker:sound-muted',
  /** The id of whoever is signed in here. lib/auth-state.ts writes it. */
  signedIn: 'tinker:signed-in',
} as const;
