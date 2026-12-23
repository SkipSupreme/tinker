import { tick } from 'svelte';

/**
 * For a button that goes away when it's pressed. Call this before the change,
 * and someone on the keyboard goes on from the first of `targets` that is
 * there afterwards. Otherwise nothing has the focus, and Tab skips what's new.
 */
export async function keepFocus(widget: HTMLElement, ...targets: string[]): Promise<void> {
  if (!widget.querySelector(':focus-visible')) return;
  await tick();
  if (widget.querySelector(':focus:not(:disabled)')) return;
  const next = targets.map((target) => widget.querySelector<HTMLElement | SVGElement>(target)).find(Boolean);
  next?.focus();
}
