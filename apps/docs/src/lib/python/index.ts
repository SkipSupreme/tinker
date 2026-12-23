/** Runs a learner's Python in their own browser. */

const SECONDS = 10;

export interface Job {
  source: string;
  /** Expressions to read once the program is done, like "a.grad". */
  ask: string[];
}

export interface Ran {
  printed: string;
  /** What `ask` came to, in the same order. Null for one that isn't there or isn't a number. */
  values: (number | null)[];
  /** `line` counts from 1 and belongs to `source`. */
  error: { kind: string; says: string; line: number | null } | null;
}

let python: Promise<Worker> | null = null;

/** Rejects when it can't be downloaded. The next call tries again. */
export function loadPython(): Promise<Worker> {
  python ??= new Promise<Worker>((resolve, reject) => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const fail = () => {
      python = null;
      worker.terminate();
      reject(new Error("Python didn't download."));
    };
    worker.onmessage = ({ data }: MessageEvent<'ready' | 'failed'>) => (data === 'ready' ? resolve(worker) : fail());
    worker.onerror = fail;
  });
  return python;
}

async function attempt(job: Job): Promise<Ran> {
  const worker = await loadPython();
  return new Promise((resolve) => {
    const end = (ran: Ran) => {
      clearTimeout(tooLong);
      resolve(ran);
    };
    /** There is no way to interrupt it, so the next program gets a new Python. */
    const stop = (kind: string, says: string) => {
      worker.terminate();
      python = null;
      end({ printed: '', values: job.ask.map(() => null), error: { kind, says, line: null } });
    };
    const tooLong = setTimeout(stop, SECONDS * 1000, 'Stopped', `It was still running after ${SECONDS} seconds. Is there a loop that never ends?`);
    worker.onmessage = ({ data }: MessageEvent<Ran>) => end(data);
    worker.onerror = (e) => stop('Crashed', e.message);
    worker.postMessage(job);
  });
}

let last: Promise<unknown> = Promise.resolve();

/** One program at a time. Each gets a clean start, so nothing is left over from the one before. */
export function runPython(source: string, ask: string[] = []): Promise<Ran> {
  const ran = last.then(() => attempt({ source, ask }));
  last = ran.catch(() => {});
  return ran;
}
