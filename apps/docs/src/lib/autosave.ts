const SAVE_AFTER_MS = 800;

export type SaveStatus = 'unsaved' | 'saved' | 'failed';
export interface SendOptions {
  /** Aborts when a newer save takes over, so an older one can't land on top of it. */
  signal: AbortSignal;
  /** The page is going away, so this has to outlive it. */
  leaving: boolean;
}

/** Saves text a moment after the typing stops. "Saved" always means the newest words. */
export class Autosave {
  readonly #send: (text: string, options: SendOptions) => Promise<boolean>;
  readonly #tell: (status: SaveStatus) => void;
  #text = '';
  #saved = '';
  #timer: ReturnType<typeof setTimeout> | undefined;
  #sending: AbortController | null = null;

  constructor(send: (text: string, options: SendOptions) => Promise<boolean>, tell: (status: SaveStatus) => void) {
    this.#send = send;
    this.#tell = tell;
  }

  /** Starts from what the server has. */
  reset(text: string): void {
    this.#text = this.#saved = text;
  }

  type(text: string): void {
    this.#text = text;
    this.#tell('unsaved');
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.save(), SAVE_AFTER_MS);
  }

  /** Now, if there is anything to save. */
  async save({ leaving = false } = {}): Promise<void> {
    clearTimeout(this.#timer);
    const text = this.#text;
    if (text === this.#saved) return;
    this.#sending?.abort();
    const mine = (this.#sending = new AbortController());
    const ok = await this.#send(text, { signal: mine.signal, leaving });
    if (this.#sending !== mine) return;
    if (ok) this.#saved = text;
    this.#tell(!ok ? 'failed' : this.#text === text ? 'saved' : 'unsaved');
  }
}
