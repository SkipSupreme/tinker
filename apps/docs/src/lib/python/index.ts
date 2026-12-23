/** Runs a learner's Python in their own browser. */

const SECONDS = 10;
/** The download is 13 MB. The files that made it stay in the browser's cache for the next try. */
const SECONDS_TO_LOAD = 120;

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
  if (python) return python;
  const loading = new Promise<Worker>((resolve, reject) => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const fail = () => {
      clearTimeout(tooLong);
      worker.terminate();
      reject(new Error("Python didn't download."));
    };
    const tooLong = setTimeout(fail, SECONDS_TO_LOAD * 1000);
    worker.onmessage = ({ data }: MessageEvent<'ready' | 'failed'>) => {
      clearTimeout(tooLong);
      if (data === 'ready') resolve(worker);
      else fail();
    };
    worker.onerror = fail;
  });
  loading.catch(() => (python = null));
  return (python = loading);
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

/**
 * One program at a time. None of them sees a name that an earlier one made. What
 * one changes inside a library, like the precision of `decimal`, does stay.
 */
export function runPython(source: string, ask: string[] = []): Promise<Ran> {
  const ran = last.then(() => attempt({ source, ask }));
  last = ran.catch(() => {});
  return ran;
}
