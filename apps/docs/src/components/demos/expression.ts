/** What ExpressionTreeBuilder knows about arithmetic: reading an expression, working it out, writing it down. */
import { spellOutPowers } from '../../lib/answer';

export type Op = '+' | '-' | '*' | '/' | '^';
type Leaf = { value: number };
export type Branch = { op: Op; left: Tree; right: Tree };
/** The minus in −2². It turns its branch over as soon as that is a number. */
type Minus = { minus: Tree };
export type Tree = Leaf | Branch | Minus;

export const isBranch = (tree: Tree): tree is Branch => 'op' in tree;

export const SIGN: Record<Op, string> = { '+': '+', '-': '-', '*': '\\times', '/': '\\div', '^': '\\text{\\textasciicircum}' };

const MOST = 1e9;
const LEAST = 1e-4;
/** Why a number can't be drawn, or nothing if it can. */
function outOfRange(value: number): string {
  if (Math.abs(value) > MOST) return 'is more than this picture can hold.';
  return value !== 0 && Math.abs(value) < LEAST ? 'is closer to 0 than this picture can show.' : '';
}

/** Reads an expression, or throws a sentence about what is wrong with it. */
export function parse(source: string): Tree {
  const text = spellOutPowers(source)
    .replaceAll('**', '^')
    .replace(/[×·]/g, '*')
    .replaceAll('÷', '/')
    .replaceAll('−', '-');
  let at = 0;
  const next = () => {
    while (text[at] === ' ') at++;
    return text[at] ?? '';
  };
  const take = <T extends string>(...signs: T[]) => (signs.includes(next() as T) ? (text[at++] as T) : null);

  function sum(): Tree {
    let left = product();
    for (let op; (op = take('+', '-')); ) left = { op, left, right: product() };
    return left;
  }
  function product(): Tree {
    let left = signed();
    for (let op; (op = take('*', '/')); ) left = { op, left, right: signed() };
    return left;
  }
  // Weaker than a power, so −2² is −(2²).
  function signed(): Tree {
    if (!take('-')) return power();
    const minus = signed();
    return 'value' in minus ? { value: -minus.value } : { minus };
  }
  function power(): Tree {
    const left = atom();
    return take('^') ? { op: '^', left, right: signed() } : left;
  }
  function atom(): Tree {
    if (take('(')) {
      const inside = sum();
      if (!take(')')) throw new Error('One of the brackets never closes.');
      return inside;
    }
    const here = next();
    const from = at;
    while (/[\d.]/.test(text[at] ?? '')) at++;
    const digits = text.slice(from, at);
    if (digits) {
      const value = Number(digits);
      if (Number.isNaN(value)) throw new Error(`${digits} isn't a number I know.`);
      if (outOfRange(value)) throw new Error(`${digits} ${outOfRange(value)}`);
      return { value };
    }
    if (!here) throw new Error('Something is missing at the end.');
    if (here === ')') throw new Error('Something is missing before the closing bracket.');
    if ('+-*/^'.includes(here)) throw new Error(`Something is missing before the ${here} sign.`);
    throw new Error(`I don't know what to do with ${here}.`);
  }

  const tree = sum();
  const left = next();
  if (left === ')') throw new Error('There is a closing bracket with nothing to close.');
  if (/[\d(]/.test(left)) throw new Error(`There is no sign before the ${left}. If you mean times, type *.`);
  if (left) throw new Error(`I don't know what to do with ${left}.`);
  return tree;
}

export function work(op: Op, l: number, r: number): number {
  if (op === '-') return work('+', l, -r);
  // 0.1 + 0.2 - 0.3 is 0, whatever floating point says.
  if (op === '+') return Math.abs(l + r) < 1e-12 * Math.abs(l) ? 0 : l + r;
  if (op === '*') return l * r;
  if (op === '/') return l / r;
  return l ** r;
}

/** Why an operation can't be done, or nothing if it can. */
export function trouble(op: Op, l: number, r: number): string {
  if (op === '/' && r === 0)
    return l === 0 ? 'Any number times 0 gives 0, so this has no single answer.' : `Nothing times 0 gives ${spoken(l)}, so this has no answer.`;
  if (op === '^' && l === 0 && r === 0) return "People don't agree about 0 to the power of 0, so I'll leave that one alone.";
  if (op === '^' && l === 0 && r < 0) return 'That would mean dividing by 0, so it has no answer.';
  const value = work(op, l, r);
  if (Number.isNaN(value)) return "I can't work out a power like that.";
  return outOfRange(value) && `The answer ${outOfRange(value)}`;
}

/** Four decimal places, with … when there are more. */
export function show(value: number): string {
  const near = Math.round(value * 1e4) / 1e4 + 0;
  return Math.abs(near - value) < 1e-9 ? String(near) : `${(Math.trunc(value * 1e4) / 1e4).toFixed(4)}\\ldots`;
}
export const spoken = (value: number) => show(value).replace('\\ldots', '…');

/** What the finished branches came to. */
export type Done = ReadonlyMap<Tree, number>;
export function valueOf(tree: Tree, done: Done): number | null {
  if ('value' in tree) return tree.value + 0;
  if (isBranch(tree)) return done.get(tree) ?? null;
  const inside = valueOf(tree.minus, done);
  return inside === null ? null : -inside + 0;
}

/** The expression as it stands, with finished branches written as numbers. */
export function write(tree: Tree, done: Done = new Map()): { tex: string; strength: number; minusFirst: boolean } {
  const value = valueOf(tree, done);
  if (value !== null) return { tex: show(value), strength: value < 0 ? 3 : 9, minusFirst: value < 0 };
  const bracket = (part: { tex: string }) => `(${part.tex})`;
  if (!isBranch(tree)) {
    const inside = write((tree as Minus).minus, done);
    return { tex: `-${inside.strength < 4 ? bracket(inside) : inside.tex}`, strength: 3, minusFirst: true };
  }
  const left = write(tree.left, done);
  const right = write(tree.right, done);
  if (tree.op === '^') return { tex: `${left.strength < 9 ? bracket(left) : left.tex}^{${right.tex}}`, strength: 4, minusFirst: false };
  const strength = tree.op === '+' || tree.op === '-' ? 1 : 2;
  const first = left.strength < strength ? bracket(left) : left.tex;
  const second = right.strength <= strength || right.minusFirst ? bracket(right) : right.tex;
  return { tex: `${first} ${SIGN[tree.op]} ${second}`, strength, minusFirst: left.minusFirst && first === left.tex };
}
