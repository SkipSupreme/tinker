import { prefersStillness } from './celebrate';

/**
 * Glides to something. A glide that is still going has to stop first, because
 * Chrome adds the two together and ends up somewhere else.
 */
export function glideTo(el: HTMLElement, block: ScrollLogicalPosition): void {
  scrollTo({ top: scrollY, behavior: 'instant' });
  el.scrollIntoView({ block, behavior: prefersStillness() ? 'auto' : 'smooth' });
}
