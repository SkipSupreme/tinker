import { prefersStillness } from '../../lib/celebrate';
import { burst } from '../../lib/confetti';
import { eggs } from '../../lib/easterEggs.svelte';

/** The otter jumps, `height` pixels up, and so does some confetti. Poked often enough, it puts its shades on. */
export function hop(otter: HTMLElement, height: number): void {
  burst(otter, eggs.countPoke() ? { count: 28, spread: 1.6 } : { count: 10, spread: 1.1 });
  if (prefersStillness()) return;
  otter.animate(
    [
      { transform: 'scale(1.05, 0.93)' },
      { transform: `translateY(${-height}px) rotate(-5deg)`, offset: 0.4 },
      { transform: 'scale(1.04, 0.96)', offset: 0.82 },
      { transform: 'none' },
    ],
    { duration: 520, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
  );
}
