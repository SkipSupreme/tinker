/** Window events that connect the lesson player to the otter and the screen-reader announcer. */
export const TINKER_EVENT = {
  /** AnnounceDetail. SrAnnouncer reads it out. */
  announce: 'tinker:announce',
  /** The end-of-lesson otter hops. */
  celebrate: 'tinker:celebrate',
  /** StuckDetail. The otter offers a hint, or stops offering it. */
  stuck: 'tinker:stuck',
} as const;

export interface AnnounceDetail {
  message: string;
}
export interface StuckDetail {
  /** Opens the hint. Null when there is nothing to offer any more. */
  showHint: (() => void) | null;
}
