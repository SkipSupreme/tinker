import { loadTinyShakespeare, type CorpusBundle } from './engine';
import { startEngine } from './model';
import { RECIPE, stopsFor, train, type Recipe, type RunLog, type Stop, type TrainEvent } from './train';

let reading: Promise<CorpusBundle> | null = null;
/** The training text, fetched once for everything on the page. */
function corpus(): Promise<CorpusBundle> {
  reading ??= loadTinyShakespeare().catch((e) => {
    reading = null;
    throw e;
  });
  return reading;
}

/** A phone that locks its screen stops the run. */
function stayAwake(): () => void {
  let lock: WakeLockSentinel | null = null;
  let over = false;
  const hold = async () => {
    if (over || document.visibilityState !== 'visible') return;
    lock = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null;
    if (over) void lock?.release();
  };
  void hold();
  document.addEventListener('visibilitychange', hold);
  return () => {
    over = true;
    document.removeEventListener('visibilitychange', hold);
    void lock?.release();
  };
}

const middle = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];

export type Phase = 'idle' | 'starting' | 'running' | 'paused' | 'finished' | 'no-gpu' | 'failed';

/** One training run, the way a widget sees it. */
export class Run {
  phase = $state<Phase>('idle');
  recipe = $state.raw<Recipe>(RECIPE);
  /** Every step's loss. It grows in place, so watch `steps` for that. */
  loss = $state.raw<number[]>([]);
  steps = $state(0);
  stops = $state.raw<Stop[]>([]);
  /** What the model is writing right now, letter by letter. */
  writing = $state('');
  secondsLeft = $state<number | null>(null);
  /** The finished model, in the order a file keeps it. */
  weights: Float32Array | null = null;

  #turn = 0;
  #enough = false;
  #carryOn: (() => void) | null = null;
  #stepTimes: number[] = [];
  #stopTime = 1000;
  #since = 0;

  get busy(): boolean {
    return this.phase === 'starting' || this.phase === 'running' || this.phase === 'paused';
  }

  get log(): RunLog {
    return { recipe: this.recipe, loss: this.loss, stops: this.stops };
  }

  /** Resolves when the run is over, however it ended. */
  async start(recipe: Recipe, stops: number[] = stopsFor(recipe.steps)): Promise<void> {
    this.abandon();
    const turn = this.#turn;
    const mine = () => turn === this.#turn;
    this.recipe = recipe;
    this.phase = 'starting';

    const sleepAgain = stayAwake();
    let engine: Awaited<ReturnType<typeof startEngine>> = null;
    try {
      const text = corpus();
      engine = await startEngine();
      if (!engine) {
        if (mine()) this.phase = 'no-gpu';
        return;
      }
      for await (const event of train(engine, await text, recipe, { stops, enough: () => this.#enough })) {
        if (!mine()) return;
        this.#take(event, stops);
        await this.#whilePaused();
        if (!mine()) return;
      }
      const weights = await engine.readWeights();
      if (!mine()) return;
      this.weights = weights;
      this.phase = 'finished';
    } catch (e) {
      console.error(e);
      if (mine()) this.phase = 'failed';
    } finally {
      engine?.destroy();
      sleepAgain();
    }
  }

  async #whilePaused(): Promise<void> {
    if (this.phase === 'paused') await new Promise<void>((resolve) => (this.#carryOn = resolve));
  }

  pause(): void {
    if (this.phase === 'running') this.phase = 'paused';
  }

  carryOn(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'running';
    this.#since = performance.now();
    this.#carryOn?.();
  }

  /** Ends the run at this step and keeps the model. */
  finishHere(): void {
    this.#enough = true;
    this.carryOn();
  }

  /** Forgets the run. */
  abandon(): void {
    this.#turn++;
    this.#carryOn?.();
    this.#carryOn = null;
    this.#enough = false;
    this.#stepTimes = [];
    this.loss = [];
    this.steps = 0;
    this.stops = [];
    this.writing = '';
    this.secondsLeft = null;
    this.weights = null;
    this.phase = 'idle';
  }

  #take(event: TrainEvent, stops: number[]): void {
    if (this.phase === 'starting') this.phase = 'running';
    if (event.kind === 'writing') {
      this.writing = event.text;
      return;
    }
    const now = performance.now();
    const took = now - this.#since;
    this.#since = now;
    if (event.kind === 'stop') {
      this.stops = [...this.stops, event.stop];
      this.writing = '';
      if (event.stop.step > 0) this.#stopTime = took;
      return;
    }
    this.loss.push(event.loss);
    this.steps = this.loss.length;
    this.#stepTimes = [...this.#stepTimes.slice(-24), took];
    const looksLeft = stops.filter((s) => s >= this.steps).length;
    this.secondsLeft = ((this.recipe.steps - this.steps) * middle(this.#stepTimes) + looksLeft * this.#stopTime) / 1000;
  }
}
