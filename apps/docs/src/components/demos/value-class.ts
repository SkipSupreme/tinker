/**
 * The Python half of ValueClassBuilder: the class, the five functions the learner
 * writes, how each one is tried out, and what its numbers say went wrong.
 */
import type { Ran } from '../../lib/python';
import { DIAMOND, NEURON, type Graph } from './graphs';

export const OPS = ['add', 'mul', 'pow', 'tanh', 'exp'] as const;
export type Op = (typeof OPS)[number];
type Lines = Record<Op, string>;

const START = `# A small micrograd, after Andrej Karpathy (MIT license).
# https://github.com/karpathy/micrograd
import math

def as_value(x):
    return x if isinstance(x, Value) else Value(x)

class Value:
    def __init__(self, data, prev=()):
        self.data = data
        self.grad = 0.0
        self._prev = prev
        self._backward = lambda: None

    def __repr__(self):
        return f"Value(data={self.data}, grad={self.grad})"
`;

const END = `    def backward(self):
        order, seen = [], set()

        def visit(box):
            if box in seen:
                return
            seen.add(box)
            for p in box._prev:
                visit(p)
            order.append(box)

        visit(self)
        self.grad = 1.0
        for box in reversed(order):
            box._backward()

    # The rest is made of what's above.
    def __radd__(self, other): return self + other
    def __rmul__(self, other): return self * other
    def __neg__(self): return self * -1
    def __sub__(self, other): return self + -other
    def __rsub__(self, other): return -self + other
    def __truediv__(self, other): return self * other ** -1
    def __rtruediv__(self, other): return self ** -1 * other
`;

/** What stands below the lines they write. It's the same for all five. */
export const BELOW = `    out._backward = _backward
    return out`;

interface Read {
  name: string;
  /** In the program. The learner sees `name`. */
  ask: string;
  right: number;
  /** How to get there, in LaTeX. */
  sum: string;
}

interface Method {
  name: string;
  above: string;
  answer: string;
  /** For when it works. */
  praise: string;
  /** 10 arrives at each of these, and then there are numbers to read. */
  checks: { at: string; reads: Read[] }[];
  python: string;
  /** What a set of wrong numbers says about the code. Null stands for any number. */
  mistakes: { got: (number | null)[]; says: string }[];
}

const SLOPES_ONLY = 'Those are the slopes on the wires. Each one still has to be multiplied by what arrived, `out.grad`.';
const HAD_FIVE = '`d` had 5 from another box already, and `=` threw it away.';

/** The boxes in here start with an underscore, so that a learner who writes `a.grad` inside a method hears that there is no `a`. */
export const METHODS: Record<Op, Method> = {
  add: {
    name: '__add__',
    above: `def __add__(self, other):
    other = as_value(other)
    out = Value(self.data + other.data, (self, other))

    def _backward():`,
    answer: 'self.grad += out.grad\nother.grad += out.grad',
    praise: 'A + hands what arrived to both sides, unchanged.',
    python: `_a, _b, _d = Value(2.0), Value(-3.0), Value(4.0)
_f = _a + _b
_f.grad = 10.0
_f._backward()
_g = _d + _d
_g.grad = 10.0
_g._backward()`,
    checks: [
      {
        at: '$a + b$, with $a = 2$ and $b = -3$',
        reads: [
          { name: 'a.grad', ask: '_a.grad', right: 10, sum: '10 \\times 1' },
          { name: 'b.grad', ask: '_b.grad', right: 10, sum: '10 \\times 1' },
        ],
      },
      { at: '$d + d$, with $d = 4$', reads: [{ name: 'd.grad', ask: '_d.grad', right: 20, sum: '10 + 10' }] },
    ],
    mistakes: [
      { got: [10, 10, 10], says: 'In `d + d` one box is on both sides, so 10 arrives at it twice. `=` throws the first 10 away.' },
      { got: [1, 1, 2], says: SLOPES_ONLY },
      { got: [-30, 20, 80], says: "That's the rule for a ×. The wires into a + have slope 1, whatever the numbers are." },
      { got: [20, -30, 80], says: 'You multiplied by the data. The wires into a + have slope 1, whatever the numbers are.' },
      { got: [null, 0, null], says: '`b` got nothing. `other` needs a line of its own.' },
      { got: [0, null, null], says: '`a` got nothing. `self` needs a line of its own.' },
    ],
  },
  mul: {
    name: '__mul__',
    above: `def __mul__(self, other):
    other = as_value(other)
    out = Value(self.data * other.data, (self, other))

    def _backward():`,
    answer: 'self.grad += other.data * out.grad\nother.grad += self.data * out.grad',
    praise: 'Each side of a × gets what arrived, times the other side.',
    python: `_a, _b, _d = Value(3.0), Value(4.0), Value(5.0)
_f = _a * _b
_f.grad = 10.0
_f._backward()
_g = _d * _d
_g.grad = 10.0
_g._backward()`,
    checks: [
      {
        at: '$a \\times b$, with $a = 3$ and $b = 4$',
        reads: [
          { name: 'a.grad', ask: '_a.grad', right: 40, sum: '10 \\times 4' },
          { name: 'b.grad', ask: '_b.grad', right: 30, sum: '10 \\times 3' },
        ],
      },
      { at: '$d \\times d$, with $d = 5$', reads: [{ name: 'd.grad', ask: '_d.grad', right: 100, sum: '50 + 50' }] },
    ],
    mistakes: [
      { got: [40, 30, 50], says: 'In `d * d` one box is on both sides, so 50 arrives at it twice. `=` throws the first 50 away.' },
      { got: [30, 40, 100], says: 'You used each box\'s own number. When `a` moves, the product moves `b` times as much, so `self` needs `other.data`.' },
      { got: [4, 3, 10], says: SLOPES_ONLY },
      { got: [10, 10, 20], says: "That's the rule for a +. On a wire into a × the slope is the other number." },
      { got: [14, 13, 30], says: 'You added the slope to what arrived. Going back along a wire, you multiply.' },
      { got: [120, 120, 500], says: 'You multiplied by `out.data`, the whole product. The slope is only the other number.' },
      { got: [null, 0, null], says: '`b` got nothing. `other` needs a line of its own.' },
      { got: [0, null, null], says: '`a` got nothing. `self` needs a line of its own.' },
    ],
  },
  pow: {
    name: '__pow__',
    above: `def __pow__(self, n):
    out = Value(self.data ** n, (self,))

    def _backward():`,
    answer: 'self.grad += n * self.data ** (n - 1) * out.grad',
    praise: 'Division works now too, because `a / b` is `a * b ** -1`.',
    python: `_a, _d = Value(2.0), Value(3.0)
_f = _a ** 4
_f.grad = 10.0
_f._backward()
_d.grad = 5.0
_g = _d ** 2
_g.grad = 10.0
_g._backward()`,
    checks: [
      { at: '$a^4$, with $a = 2$', reads: [{ name: 'a.grad', ask: '_a.grad', right: 320, sum: '10 \\times 4 \\times 2^3' }] },
      { at: '$d^2$, with $d = 3$, and `d.grad` was 5 before', reads: [{ name: 'd.grad', ask: '_d.grad', right: 65, sum: '5 + 10 \\times 2 \\times 3' }] },
    ],
    mistakes: [
      { got: [320, 60], says: HAD_FIVE },
      { got: [80, 35], says: "`n` is missing in front. The slope of $x^n$ is $n\\,x^{n-1}$." },
      { got: [640, 185], says: '`n` is in front, where it belongs. The power that stays behind is one less.' },
      { got: [32, 11], says: 'That\'s the slope on the wire. It still has to be multiplied by what arrived, `out.grad`.' },
      { got: [240, 65], says: 'You multiplied by `n - 1`. To raise something to a power, Python wants `**`.' },
      { got: [54, 13], says: 'Python takes the power before the minus. Put brackets around `n - 1`.' },
      { got: [639, 184], says: 'Python takes the power before the minus. Put brackets around `n - 1`.' },
    ],
  },
  tanh: {
    name: 'tanh',
    above: `def tanh(self):
    out = Value(math.tanh(self.data), (self,))

    def _backward():`,
    answer: 'self.grad += (1 - out.data ** 2) * out.grad',
    praise: 'It never had to look at what went in.',
    // The tanh of asinh(1) is the square root of a half, so the slope there is a half.
    python: `_a, _d = Value(math.asinh(1)), Value(0.0)
_f = _a.tanh()
_f.grad = 10.0
_f._backward()
_d.grad = 5.0
_g = _d.tanh()
_g.grad = 10.0
_g._backward()`,
    checks: [
      { at: '$\\tanh a$, with $a = 0.881$, which comes out as 0.707', reads: [{ name: 'a.grad', ask: '_a.grad', right: 5, sum: '10 \\times (1 - 0.707^2)' }] },
      { at: '$\\tanh d$, with $d = 0$, and `d.grad` was 5 before', reads: [{ name: 'd.grad', ask: '_d.grad', right: 15, sum: '5 + 10 \\times (1 - 0^2)' }] },
    ],
    mistakes: [
      { got: [5, 10], says: HAD_FIVE },
      { got: [0.5, 6], says: 'That\'s the slope on the wire. It still has to be multiplied by what arrived, `out.grad`.' },
      { got: [10 * (1 - Math.asinh(1) ** 2), 15], says: 'You squared what went in. The slope comes from what came out, `out.data`.' },
      { got: [10 * (1 - Math.SQRT1_2), 15], says: 'Nearly. `out.data` has to be squared before you take it from 1.' },
      { got: [10 * Math.SQRT1_2, 5], says: 'You sent back the output itself. The slope is 1 minus its square.' },
      { got: [10 * (1 - Math.tanh(Math.SQRT1_2) ** 2), 15], says: '`out.data` has been through tanh already, and this sends it through again.' },
      { got: [-4, 6], says: 'Python multiplies before it takes away. Put brackets around `1 - out.data ** 2`.' },
    ],
  },
  exp: {
    name: 'exp',
    above: `def exp(self):
    out = Value(math.exp(self.data), (self,))

    def _backward():`,
    answer: 'self.grad += out.data * out.grad',
    praise: 'On $e^x$ the output is the slope.',
    python: `_a, _d = Value(2.0), Value(0.0)
_f = _a.exp()
_f.grad = 10.0
_f._backward()
_d.grad = 5.0
_g = _d.exp()
_g.grad = 10.0
_g._backward()`,
    checks: [
      { at: '$e^a$, with $a = 2$, which comes out as 7.389', reads: [{ name: 'a.grad', ask: '_a.grad', right: 10 * Math.exp(2), sum: '10 \\times 7.389' }] },
      { at: '$e^d$, with $d = 0$, and `d.grad` was 5 before', reads: [{ name: 'd.grad', ask: '_d.grad', right: 15, sum: '5 + 10 \\times 1' }] },
    ],
    mistakes: [
      { got: [10 * Math.exp(2), 10], says: HAD_FIVE },
      { got: [Math.exp(2), 6], says: 'That\'s the slope on the wire. It still has to be multiplied by what arrived, `out.grad`.' },
      { got: [10, 15], says: 'You passed on what arrived. The slope of $e^x$ is 1 only where the curve is 1 high.' },
      { got: [20, 5], says: 'You used what went in. On $e^x$ the slope is as big as the height, and the height came out.' },
      { got: [20 * Math.E, 5], says: "That's the rule for $x^n$, where the bottom moves and the power stays. In $e^x$ the power moves." },
      { got: [10 * Math.exp(Math.exp(2)), 5 + 10 * Math.E], says: '`out.data` is $e^x$ already, and this takes it again.' },
    ],
  },
};

/** The whole class as they would save it in a file. */
export function classText(lines: Lines): string {
  return build(lines, '').source.trimEnd();
}

interface Typed {
  /** The method these lines are in. Null for the program under the class. */
  method: string | null;
  /** The number of their first line in the source. */
  from: number;
  lines: string[];
}
export interface Program {
  source: string;
  typed: Typed[];
}

/** Without the spaces that every line starts with. */
function flush(text: string): string[] {
  const lines = text.replaceAll('\t', '    ').split('\n');
  const common = Math.min(...lines.filter((line) => line.trim()).map((line) => line.length - line.trimStart().length));
  return lines.map((line) => line.slice(common));
}

/** A function with nothing in it isn't Python. */
const body = (text: string) => (text.split('\n').some((line) => line.trim() && !line.trim().startsWith('#')) ? text : `${text}\npass`.trim());

/** The class with their lines in it, then `main`. It remembers which lines are theirs. */
export function build(lines: Lines, main: string, mainIsTheirs = false): Program {
  const source: string[] = [];
  const typed: Typed[] = [];
  const put = (text: string[], indent: number) => source.push(...text.map((line) => (line.trim() ? ' '.repeat(indent) + line : '')));
  const putTheirs = (method: string | null, text: string, indent: number) => {
    typed.push({ method, from: source.length + 1, lines: flush(text) });
    put(flush(text), indent);
  };
  put(START.split('\n'), 0);
  for (const op of OPS) {
    put(METHODS[op].above.split('\n'), 4);
    putTheirs(METHODS[op].name, body(lines[op]), 12);
    put([...BELOW.split('\n'), ''], 4);
  }
  put(END.split('\n'), 0);
  if (mainIsTheirs) putTheirs(null, main, 0);
  else put(main.split('\n'), 0);
  return { source: source.join('\n'), typed };
}

/** What Python's own words leave out. The first that fits. */
const HELP: { kind: string; has?: string; inMethod?: true; says: string }[] = [
  { kind: 'NameError', has: "'tanh'", says: 'It lives in `math`, so it is `math.tanh`.' },
  { kind: 'NameError', has: "'exp'", says: 'It lives in `math`, so it is `math.exp`.' },
  { kind: 'NameError', inMethod: true, says: 'In here the box itself is `self`, the one it meets is `other`, and the new one is `out`.' },
  { kind: 'UnboundLocalError', says: 'Say whose it is, as in `self.grad`.' },
  { kind: 'AttributeError', has: "'Value' object", says: 'The numbers in a box are called `data` and `grad`.' },
  { kind: 'TypeError', has: 'for ^', says: 'Python writes a power as `**`.' },
  { kind: 'TypeError', has: 'not callable', says: 'Python wants a `*` between two things that you multiply.' },
  { kind: 'SyntaxError', says: 'Look for a sign or a bracket that is missing.' },
  { kind: 'IndentationError', says: 'Lines that belong together start in the same place.' },
];

export interface Trouble {
  /** Their line, when it was one of theirs. */
  at: { method: string | null; number: number; text: string } | null;
  /** In Python's own words. */
  python: string;
  help: string;
}

export function explain(error: NonNullable<Ran['error']>, { typed }: Program): Trouble {
  // This one isn't Python speaking, but lib/python.
  if (error.kind === 'Stopped') return { at: null, python: '', help: error.says };
  // One line further also counts. That's where Python finds out that something never ended.
  const piece = typed.find(({ from, lines }) => error.line !== null && error.line >= from && error.line <= from + lines.length);
  const help = HELP.find(({ kind, has, inMethod }) => kind === error.kind && error.says.includes(has ?? '') && (!inMethod || piece?.method));
  let at: Trouble['at'] = null;
  if (piece) {
    let i = Math.min(error.line! - piece.from, piece.lines.length - 1);
    while (i > 0 && !piece.lines[i].trim()) i--;
    at = { method: piece.method, number: i + 1, text: piece.lines[i].trim() };
  }
  return { at, python: error.says, help: help?.says ?? '' };
}

export const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));

export const readsOf = (op: Op): Read[] => METHODS[op].checks.flatMap((check) => check.reads);

export const holdsABox = (name: string) => `\`${name}\` holds a whole box now, where a number belongs. Did you leave out a \`.data\` or a \`.grad\`?`;

/** Null when it's right, or what to say about the numbers. */
export function whatWentWrong(op: Op, values: Ran['values']): string | null {
  const reads = readsOf(op);
  const lost = reads.find((_, i) => values[i] === null);
  if (lost) return holdsABox(lost.name);
  const got = values as number[];
  if (reads.every((read, i) => near(got[i], read.right))) return null;
  // d has 5 before anything runs, so ask about the first box.
  if (METHODS[op].checks[0].reads.every((_, i) => got[i] === 0)) return 'Nothing was sent back. The line has to change `self.grad`.';
  const known = METHODS[op].mistakes.find((mistake) => mistake.got.every((value, i) => value === null || near(got[i], value)));
  return known?.says ?? 'A box gets what arrived at `out`, times the slope on its own wire, on top of what it had.';
}

export interface Walk {
  name: string;
  graph: Graph;
  python: string;
  /** Which of their functions it uses, and how often. */
  uses: Partial<Record<Op, number>>;
  /** What came out of the walk by hand. */
  hand: string;
}

export const WALKS: Walk[] = [
  {
    name: 'The diamond',
    graph: DIAMOND,
    python: `x = Value(1.0)
a = 3 * x
b = a + 1
c = 2 * a
d = b * c
d.backward()`,
    uses: { mul: 3, add: 1 },
    hand: 'By hand, $x$ got 42.',
  },
  {
    name: 'The neuron',
    graph: NEURON,
    python: `w, x = Value(-3.0), Value(2.0)
b = Value(6.8813735870195432)
p = w * x
n = p + b
o = n.tanh()
o.backward()`,
    uses: { mul: 1, add: 1, tanh: 1 },
    hand: 'By hand, $w$ got 1, $x$ got $-1.5$ and $b$ got 0.5.',
  },
];

/** One line is missing, and w never comes to rest. */
export const TRAINING = `w = Value(0.0)
path = [w.data]
for step in range(20):
    L = (2 * w - 1) ** 2
    L.backward()
    w.data -= 0.05 * w.grad
    path.append(w.data)`;

/** The step they're at when it ends doesn't matter much. 40 fill the chart. */
export const TRAINING_ASKS = [...Array.from({ length: 41 }, (_, i) => `path[${i}]`), 'w.grad'];

export function readTraining(values: Ran['values']): { path: number[]; settled: boolean; says: string } {
  const grad = values.at(-1) ?? null;
  const path = values.slice(0, -1).filter((v): v is number => Number.isFinite(v));
  const last = path.at(-1);
  if (path.length < 2 || last === undefined) return { path, settled: false, says: 'There is nothing to draw. The chart reads the list called `path`.' };
  if (path.every((w) => w === path[0])) return { path, settled: false, says: '`w` never moved. By the time it was used, the gradient was 0 again.' };
  // The slope of (2w - 1)² is 8w - 4. A clean gradient is that, or 0 when it's cleared at the end.
  const clean = grad === null || near(grad, 0) || near(grad, 8 * path.at(-2)! - 4);
  if (!clean) return { path, settled: false, says: '`w` runs past 0.5, turns around and runs past it again. In `w.grad`, every new slope lands on top of all the old ones.' };
  const settled = Math.abs(last - 0.5) < 0.01;
  return { path, settled, says: settled ? 'Every step starts from a clean gradient, and `w` comes to rest at 0.5.' : `The gradient is clean now, but \`w\` ends at ${Number(last.toFixed(2))}. The best \`w\` is 0.5.` };
}
