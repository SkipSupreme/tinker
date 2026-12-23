/** One function per moment worth marking. DESIGN.md has the table these follow. */
import { play } from './sound';
import { burst } from './confetti';
import { TINKER_EVENT, type AnnounceDetail } from './events';

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

export const prefersStillness = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function buzz(pattern: number | number[]): void {
  // Firefox and Safari have no vibrate, and some browsers refuse it in iframes.
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* no buzz */
  }
}

/** Speaks to screen readers through SrAnnouncer. */
export function announce(message: string): void {
  window.dispatchEvent(new CustomEvent<AnnounceDetail>(TINKER_EVENT.announce, { detail: { message } }));
}

async function flash(el: HTMLElement, className: string, ms: number): Promise<void> {
  el.classList.add(className);
  await wait(ms);
  el.classList.remove(className);
}

export function celebrateCorrect(at: HTMLElement): void {
  play('ding');
  burst(at, { count: 6 });
  buzz(10);
  void flash(at, 'halo-pulse', 320);
}

export function shake(el: HTMLElement): void {
  void flash(el, 'wrong-shake', 240);
}

function finish(card: HTMLElement, level: 'lesson' | 'module', symbols: number, pattern: number | number[]): void {
  window.dispatchEvent(new CustomEvent(TINKER_EVENT.celebrate));
  play(level === 'module' ? 'anthem' : 'chime');
  buzz(pattern);
  burst(card, { count: symbols, spread: level === 'module' ? 1.6 : 1 });
}

export function celebrateLesson(card: HTMLElement): void {
  finish(card, 'lesson', 14, 50);
  announce('Lesson complete.');
}

export function celebrateModule(card: HTMLElement): void {
  finish(card, 'module', 28, [50, 100, 50]);
  announce('Module complete.');
}
