import { openFile, openModel, referenceModel, type ModelFile, type OpenModel } from './model';
import { savedModel } from './saved';

/** The model that the panels on a page write with. They share one, because each would want a GPU of its own. */
class Voice {
  /** Their own model, when this browser has one. */
  mine = $state.raw<ModelFile | null>(null);
  which = $state<'mine' | 'ours'>('ours');
  /** Null while it opens. */
  model = $state.raw<OpenModel | null>(null);
  hasFailed = $state(false);

  #ours: ModelFile | null = null;
  #panels = 0;
  #turn = 0;

  /** A panel calls this when it arrives, and what it gets back when it leaves. */
  join(): () => void {
    if (this.#panels++ === 0) void this.#open();
    return () => {
      if (--this.#panels === 0) this.#close();
    };
  }

  /** Closes the model, and whatever is opening one now finds out that it's too late. */
  #close(): number {
    this.model?.close();
    this.model = null;
    this.hasFailed = false;
    return ++this.#turn;
  }

  async #open(): Promise<void> {
    const turn = this.#close();
    const saved = await savedModel();
    // One that won't open was saved by an older version of the course.
    const mine = saved && (await openFile(saved.file).catch(() => null));
    if (turn !== this.#turn) return;
    this.mine = mine;
    await this.use(mine ? 'mine' : 'ours');
  }

  async use(which: 'mine' | 'ours'): Promise<void> {
    const turn = this.#close();
    this.which = which;
    try {
      const file = which === 'mine' ? this.mine : (this.#ours ??= await referenceModel());
      if (!file) throw new Error('There is no model of their own to open.');
      const opened = await openModel(file.weights);
      if (turn === this.#turn) this.model = opened;
      else opened.close();
    } catch (e) {
      console.error(e);
      if (turn === this.#turn) this.hasFailed = true;
    }
  }
}

export const voice = new Voice();
