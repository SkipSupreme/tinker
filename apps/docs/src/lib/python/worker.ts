/** Python itself, away from the page so that index.ts can stop it. */
import type { Job, Ran } from './index';

const HOME = '/python/';

const RUN = `
import contextlib, io, traceback

def run(source, ask):
    space = {'__name__': '__main__'}
    printed = io.StringIO()
    error = None
    try:
        with contextlib.redirect_stdout(printed):
            exec(compile(source, 'lesson.py', 'exec'), space)
    except BaseException as e:
        # The last line of theirs that was running, not one inside a library.
        lines = [f.lineno for f in traceback.extract_tb(e.__traceback__) if f.filename == 'lesson.py']
        line = e.lineno if isinstance(e, SyntaxError) else lines[-1] if lines else None
        says = e.msg if isinstance(e, SyntaxError) else str(e)
        error = {'kind': type(e).__name__, 'says': says, 'line': line}
    values = []
    for name in ask:
        try:
            values.append(float(eval(name, space)))
        except Exception:
            values.append(None)
    return {'printed': printed.getvalue(), 'values': values, 'error': error}
run
`;

async function start(): Promise<void> {
  const { loadPyodide } = (await import(/* @vite-ignore */ `${HOME}pyodide.mjs`)) as typeof import('pyodide');
  const python = await loadPyodide({ indexURL: HOME });
  const run = python.runPython(RUN);

  self.onmessage = ({ data: { source, ask } }: MessageEvent<Job>) => {
    const names = python.toPy(ask);
    const result = run(source, names);
    const ran: Ran = result.toJs({ dict_converter: Object.fromEntries });
    result.destroy();
    names.destroy();
    // Python's None arrives as undefined.
    self.postMessage({ ...ran, values: ran.values.map((v) => v ?? null), error: ran.error ?? null });
  };
}

start().then(
  () => self.postMessage('ready'),
  () => self.postMessage('failed'),
);
