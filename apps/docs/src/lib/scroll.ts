import { prefersStillness } from './celebrate';

const behavior = (): ScrollBehavior => (prefersStillness() ? 'auto' : 'smooth');

/** A glide that is still going has to stop first, because Chrome adds the two together and ends up somewhere else. */
const holdStill = () => scrollTo({ top: scrollY, behavior: 'instant' });

/** Glides to something. */
export function glideTo(el: HTMLElement, block: ScrollLogicalPosition): void {
  holdStill();
  el.scrollIntoView({ block, behavior: behavior() });
}

/** Space between something and the edge it was brought in from. */
const ROOM = 16;

/**
 * Glides as far as it takes to see something, and no further. On a phone the keyboard
 * covers the lower half of the page, and scrollIntoView doesn't know that in Safari.
 */
export function glideIntoSight(el: HTMLElement): void {
  holdStill();
  const box = el.getBoundingClientRect();
  const { offsetTop, height } = visualViewport ?? { offsetTop: 0, height: innerHeight };
  const bar = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const above = box.top - Math.max(offsetTop, bar) - ROOM;
  const below = box.bottom - (offsetTop + height) + ROOM;
  // Something too tall for the window is read from the top.
  const by = above < 0 ? above : Math.min(above, Math.max(0, below));
  if (by !== 0) scrollBy({ top: by, behavior: behavior() });
}
