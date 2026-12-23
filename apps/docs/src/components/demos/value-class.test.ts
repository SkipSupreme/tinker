import { loadPyodide } from 'pyodide';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Ran } from '../../lib/python';
import { forward, sendBack, wiresOf, type Graph, type Numbers } from './graphs';
import { build, classText, explain, METHODS, OPS, readsOf, readTraining, TRAINING, TRAINING_ASKS, WALKS, whatWentWrong, type Op, type Program } from './value-class';

// The Python that learners get, without the worker around it. It only ever runs the programs in this file.
let run: (program: Program, ask: string[]) => Ran;
beforeAll(async () => {
  const python = await loadPyodide();
  const go = python.runPython(`
import contextlib, io, traceback
def run(source, ask):
    space, printed, error = {}, io.StringIO(), None
    try:
        with contextlib.redirect_stdout(printed):
            exec(compile(source, 'lesson.py', 'exec'), space)
    except Exception as e:
        lines = [f.lineno for f in traceback.extract_tb(e.__traceback__) if f.filename == 'lesson.py']
        syntax = isinstance(e, SyntaxError)
        error = {'kind': type(e).__name__, 'says': e.msg if syntax else str(e), 'line': e.lineno if syntax else lines[-1]}
    values = []
    for name in ask:
        try:
            values.append(float(eval(name, space)))
        except Exception:
            values.append(None)
    return {'printed': printed.getvalue(), 'values': values, 'error': error}
run`);
  run = ({ source }, ask) => {
    const ran = go(source, python.toPy(ask)).toJs({ dict_converter: Object.fromEntries }) as Ran;
    return { ...ran, values: ran.values.map((v) => v ?? null), error: ran.error ?? null };
  };
}, 120_000);

const RIGHT = Object.fromEntries(OPS.map((op) => [op, METHODS[op].answer])) as Record<Op, string>;

function attempt(op: Op, lines: string): string | null {
  const program = build({ ...RIGHT, [op]: lines }, METHODS[op].python);
  const { values, error } = run(program, readsOf(op).map((read) => read.ask));
  expect(error).toBeNull();
  return whatWentWrong(op, values);
}

/** Wrong answers that people give, in the order of the messages in METHODS. */
const WRONG: Record<Op, string[]> = {
  add: [
    'self.grad = out.grad\nother.grad = out.grad',
    'self.grad += 1\nother.grad += 1',
    'self.grad += other.data * out.grad\nother.grad += self.data * out.grad',
    'self.grad += self.data * out.grad\nother.grad += other.data * out.grad',
    'self.grad += out.grad',
    'other.grad += out.grad',
  ],
  mul: [
    'self.grad = other.data * out.grad\nother.grad = self.data * out.grad',
    'self.grad += self.data * out.grad\nother.grad += other.data * out.grad',
    'self.grad += other.data\nother.grad += self.data',
    'self.grad += out.grad\nother.grad += out.grad',
    'self.grad += other.data + out.grad\nother.grad += self.data + out.grad',
    'self.grad += out.data * out.grad\nother.grad += out.data * out.grad',
    'self.grad += other.data * out.grad',
    'other.grad += self.data * out.grad',
  ],
  pow: [
    'self.grad = n * self.data ** (n - 1) * out.grad',
    'self.grad += self.data ** (n - 1) * out.grad',
    'self.grad += n * self.data ** n * out.grad',
    'self.grad += n * self.data ** (n - 1)',
    'self.grad += n * self.data * (n - 1) * out.grad',
    'self.grad += n * self.data ** n - 1 * out.grad',
    'self.grad += out.grad * n * self.data ** n - 1',
  ],
  tanh: [
    'self.grad = (1 - out.data ** 2) * out.grad',
    'self.grad += 1 - out.data ** 2',
    'self.grad += (1 - self.data ** 2) * out.grad',
    'self.grad += (1 - out.data) * out.grad',
    'self.grad += out.data * out.grad',
    'self.grad += (1 - math.tanh(out.data) ** 2) * out.grad',
    'self.grad += 1 - out.data ** 2 * out.grad',
  ],
  exp: [
    'self.grad = out.data * out.grad',
    'self.grad += out.data',
    'self.grad += out.grad',
    'self.grad += self.data * out.grad',
    'self.grad += self.data * math.exp(self.data - 1) * out.grad',
    'self.grad += math.exp(out.data) * out.grad',
  ],
};

describe('the five functions', () => {
  it.each(OPS)('%s: the answer passes', (op) => {
    expect(attempt(op, METHODS[op].answer)).toBeNull();
  });

  it('takes any other right way to write it', () => {
    expect(attempt('mul', '  other.grad = other.grad + out.grad*self.data\n  self.grad = self.grad + out.grad*other.data')).toBeNull();
    expect(attempt('pow', 'slope = n * self.data ** (n - 1)\nself.grad += slope * out.grad')).toBeNull();
    expect(attempt('tanh', 'self.grad += out.grad / math.cosh(self.data) ** 2')).toBeNull();
    expect(attempt('exp', 'self.grad += math.exp(self.data) * out.grad')).toBeNull();
  });

  it.each(OPS)('%s: every wrong answer hears what is wrong with it', (op) => {
    expect(WRONG[op].map((lines) => attempt(op, lines))).toEqual(METHODS[op].mistakes.map((mistake) => mistake.says));
  });

  it('has something to say about everything else', () => {
    expect(attempt('add', '')).toContain('Nothing was sent back');
    expect(attempt('mul', '# self.grad +=')).toContain('Nothing was sent back');
    expect(attempt('mul', 'self.grad += other * out.grad\nother.grad += self.data * out.grad')).toContain('`a.grad` holds a whole box');
    expect(attempt('mul', 'self.grad += 7\nother.grad += 9')).toContain('A box gets what arrived');
  });
});

describe('errors', () => {
  const trouble = (op: Op, lines: string) => {
    const program = build({ ...RIGHT, [op]: lines }, METHODS[op].python);
    return explain(run(program, []).error!, program);
  };

  it('points at the line they typed', () => {
    expect(trouble('mul', 'self.grad += other.data * out.grad\nother.grad += self.dat * out.grad')).toEqual({
      at: { method: '__mul__', number: 2, text: 'other.grad += self.dat * out.grad' },
      python: "'Value' object has no attribute 'dat'",
      help: 'The numbers in a box are called `data` and `grad`.',
    });
    expect(trouble('tanh', 'self.grad += (1 - out.data ** 2 * out.grad').at).toEqual({ method: 'tanh', number: 1, text: 'self.grad += (1 - out.data ** 2 * out.grad' });
    expect(trouble('add', '\nif True:\n').at).toEqual({ method: '__add__', number: 2, text: 'if True:' });
  });

  it.each([
    ['add', 'a.grad += out.grad', '`self`'],
    ['tanh', 'self.grad += (1 - tanh(self.data) ** 2) * out.grad', '`math.tanh`'],
    ['exp', 'self.grad += exp(self.data) * out.grad', '`math.exp`'],
    ['tanh', 'self.grad += (1 - out.data ^ 2) * out.grad', '`**`'],
    ['mul', 'grad += other.data * out.grad', 'whose'],
    ['pow', 'self.grad += n(self.data ** (n - 1)) * out.grad', '`*`'],
    ['mul', 'self.grad += other.data out.grad', 'missing'],
    ['add', 'self.grad += out.grad\n  other.grad += out.grad', 'same place'],
  ] as const)('%s: "%s" gets a word of help', (op, lines, help) => {
    expect(trouble(op, lines).help).toContain(help);
  });

  it('counts from the top of their own program', () => {
    const program = build(RIGHT, 'a = Value(2.0)\nf = a * b\nprint(f)', true);
    expect(explain(run(program, []).error!, program)).toEqual({ at: { method: null, number: 2, text: 'f = a * b' }, python: "name 'b' is not defined", help: '' });
  });
});

describe('the whole class', () => {
  /** Module 12, lesson 2, the way the widgets do it. */
  function byHand({ boxes, inputs }: Graph): Numbers {
    const wires = wiresOf(boxes, forward(boxes, inputs));
    return boxes.toReversed().reduce((grad, box) => sendBack(box.name, wires, grad), { [boxes.at(-1)!.name]: 1 } as Numbers);
  }

  it.each(WALKS)('$name: Python agrees with the walk by hand', ({ graph, python }) => {
    const names = graph.boxes.map((box) => box.name);
    const { values, error } = run(build(RIGHT, python), names.map((name) => `${name}.grad`));
    expect(error).toBeNull();
    const grad = byHand(graph);
    names.forEach((name, i) => expect(values[i]).toBeCloseTo(grad[name], 9));
  });

  it('works for everything that is made of the five', () => {
    const f = (x: number, y: number) => (x - y / 3) / (2 - x) + Math.exp(-x) * Math.tanh(3 * y) - 1 / y ** 2;
    const python = 'x, y = Value(0.7), Value(-1.3)\nf = (x - y / 3) / (2 - x) + (-x).exp() * (3 * y).tanh() - 1 / y ** 2\nf.backward()';
    const [value, dx, dy] = run(build(RIGHT, python), ['f.data', 'x.grad', 'y.grad']).values;
    const h = 1e-6;
    expect(value).toBeCloseTo(f(0.7, -1.3), 12);
    expect(dx).toBeCloseTo((f(0.7 + h, -1.3) - f(0.7 - h, -1.3)) / (2 * h), 8);
    expect(dy).toBeCloseTo((f(0.7, -1.3 + h) - f(0.7, -1.3 - h)) / (2 * h), 8);
  });

  it('prints as one file', () => {
    expect(classText(RIGHT)).toContain('        def _backward():\n            self.grad += out.grad\n            other.grad += out.grad\n        out._backward = _backward\n        return out\n\n    def __mul__');
  });
});

describe('training', () => {
  const train = (program: string) => readTraining(run(build(RIGHT, program, true), TRAINING_ASKS).values);

  it('swings until the gradient is cleared', () => {
    const { path, settled, says } = train(TRAINING);
    expect(path).toHaveLength(21);
    expect([Math.min(...path), Math.max(...path)].map((w) => Number(w.toFixed(2)))).toEqual([-0.03, 1.02]);
    expect(settled).toBe(false);
    expect(says).toContain('on top of');
  });

  it.each([
    ['before the walk back', TRAINING.replace('    L.backward()', '    w.grad = 0.0\n    L.backward()')],
    ['at the start of a step', TRAINING.replace('    L =', '    w.grad = 0\n    L =')],
    ['at the end of a step', `${TRAINING}\n    w.grad = 0`],
  ])('comes to rest when it is cleared %s', (_, program) => {
    expect(train(program)).toMatchObject({ settled: true, says: expect.stringContaining('comes to rest') });
  });

  it('knows the other ways to put the line in the wrong place', () => {
    expect(train(TRAINING.replace('    w.data -=', '    w.grad = 0\n    w.data -=')).says).toContain('never moved');
    expect(train(TRAINING.replace('for step', 'w.grad = 0\nfor step')).says).toContain('on top of');
    expect(train(TRAINING.replace('path.append', '# path.append')).says).toContain('nothing to draw');
    expect(train(TRAINING.replace('    L =', '    w.grad = 0\n    L =').replace('0.05', '0.001')).says).toContain('ends at 0.07');
  });
});
