/** Things the otter does if you know to ask. DESIGN.md lists them. */

const KONAMI = 'ArrowUp ArrowUp ArrowDown ArrowDown ArrowLeft ArrowRight ArrowLeft ArrowRight b a';
const NAME = 't i n k e r';
const SHADES_MS = 10_000;

const isTyping = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || el.matches('input, textarea, select'));

class Eggs {
  sunglasses = $state(false);
  #pokes = 0;

  /** Counts a poke, and says whether it earned the big burst. */
  countPoke(): boolean {
    this.#pokes += 1;
    return this.#pokes % 10 === 0;
  }

  /** Watches the keyboard. `onName` runs when someone types "tinker". Returns the undo. */
  listen(onName: () => void): () => void {
    let recent: string[] = [];
    let shades = 0;
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      recent = [...recent, e.key.length === 1 ? e.key.toLowerCase() : e.key].slice(-10);
      const typed = recent.join(' ');
      if (typed === KONAMI) {
        this.sunglasses = true;
        clearTimeout(shades);
        shades = window.setTimeout(() => (this.sunglasses = false), SHADES_MS);
      } else if (typed.endsWith(NAME)) {
        recent = [];
        onName();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(shades);
    };
  }
}

export const eggs = new Eggs();
