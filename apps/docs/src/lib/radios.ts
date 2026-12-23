/** Which radio button of a group an arrow key goes to. Null for any other key. */
export function radioAfter(e: KeyboardEvent, at: number, count: number): number | null {
  const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (!by) return null;
  // Or the page scrolls as well.
  e.preventDefault();
  return (at + by + count) % count;
}
