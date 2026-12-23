/** Going through a lesson without the mouse. Enter presses the green button of the step somebody is on, and a digit goes into its box. */

/** A second press right after a step has opened was meant for the one before. */
const TOO_SOON_MS = 400;

const isVisible = (el: HTMLElement) => el.getClientRects().length > 0;
const isOnScreen = (el: HTMLElement) => {
  const { top, bottom } = el.getBoundingClientRect();
  return bottom > 0 && top < innerHeight;
};

/** `movedAt` says when the page last went to a step, on the clock that events use. */
export function listenForKeys(root: HTMLElement, movedAt: () => number): void {
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    // Only while nothing else wants the key. Before the first click, that is the page itself.
    const on = e.target === document.body ? root.querySelector<HTMLElement>('[data-step][data-state="open"]') : (e.target as HTMLElement);
    if (!on?.matches('[data-step]')) return;

    const box = on.querySelector<HTMLInputElement>('[data-input]:enabled');
    // The character itself arrives in the box a moment later.
    if (box && /^[-\d.,]$/.test(e.key)) return box.focus();
    if (e.key !== 'Enter') return;
    const green = [...on.querySelectorAll<HTMLElement>('[data-continue], [data-check-button], [data-onward]')].find(isVisible);
    if (!green || !isOnScreen(green)) return;
    e.preventDefault();
    if (e.timeStamp - movedAt() < TOO_SOON_MS) return;
    const isAnswered = !!box?.value.trim() || !!on.querySelector('[data-choice-option]:is([aria-pressed="true"], [aria-checked="true"])');
    if (green.matches('[data-check-button]') && !isAnswered) (box ?? on.querySelector<HTMLElement>('[data-choice-option]'))?.focus();
    else green.click();
  });
}
