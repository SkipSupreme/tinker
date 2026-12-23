/** What ExpressionRewriter knows about algebra: how a line is written, which moves it allows, and what to do next. */
import { gcd, sum, term } from './algebra';

/** One signed piece of a sum: 6x, -4, or a bracket such as 3(2x + 5). */
export interface Piece {
  k: number;
  letter?: string;
  inside?: [Piece, Piece];
}
export type Line = Piece[];

export const value = (line: Line, at: number): number =>
  line.reduce((total, p) => total + p.k * (p.inside ? value(p.inside, at) : p.letter ? at : 1), 0);

export const write = (p: Piece): string =>
  p.inside ? term(String(p.k), `(${writeLine(p.inside)})`) : p.letter ? term(String(p.k), p.letter) : String(p.k);
export const writeLine = (line: Line): string => sum(...line.map(write));

/** The same in words. A screen reader gets no name out of a formula. */
export function say({ k, letter, inside }: Piece): string {
  const size = Math.abs(k);
  const what = inside ? `${size === 1 ? '' : `${size} times `}the bracket ${sayLine(inside)}` : letter ? `${size === 1 ? '' : size}${letter}` : size;
  return `${k < 0 ? 'minus ' : ''}${what}`;
}
export const sayLine = (line: Line): string =>
  line.map((p, i) => (i === 0 ? '' : `${p.inside || line[i - 1].inside ? ',' : ''} ${p.k < 0 ? '' : 'plus '}`) + say(p)).join('');

const times = (k: number, p: Piece): Piece => ({ ...p, k: k * p.k });
export const isLike = (a: Piece, b: Piece): boolean => !a.inside && !b.inside && a.letter === b.letter;
export const hasPair = (line: Line): boolean => line.some((p, i) => line.some((q, j) => j > i && isLike(p, q)));

/** Both ways a bracket gets opened, the right one and the one that forgets the second term. */
export function openings({ k, inside }: Piece, turn: number): Line[] {
  const [first, second] = inside!;
  const right = [times(k, first), times(k, second)];
  // With a minus in front, forgetting the second term means not flipping its sign.
  const wrong = [times(k, first), times(k > 0 ? 1 : -k, second)];
  // They trade places from line to line, or people would learn where to tap.
  return turn % 2 === 1 ? [wrong, right] : [right, wrong];
}

/** Adds two like terms and leaves the result where the first of them was. */
export function merge(line: Line, i: number, j: number): Line {
  const [keep, drop] = [Math.min(i, j), Math.max(i, j)];
  return line.map((p, at) => (at === keep ? { ...p, k: p.k + line[drop].k } : p)).filter((_, at) => at !== drop);
}

/** 6x - 6 as 6(x - 1), or null when the terms have nothing in common. */
export function factorOut(line: Line): Line | null {
  if (line.length !== 2) return null;
  const shared = gcd(line[0].k, line[1].k);
  const [first, second] = line.map((p) => ({ ...p, k: p.k / shared }));
  return shared > 1 ? [{ k: shared, inside: [first, second] }] : null;
}

/** What to say under a line, given the piece they're holding. */
export function whatNext(line: Line, held: number | null) {
  const hasBracket = line.some((p) => p.inside);
  if (held !== null) {
    if (line[held].inside) return 'opening';
    if (line.some((p, i) => i !== held && isLike(p, line[held]))) return 'partner';
    return hasBracket ? 'inside' : 'alone';
  }
  if (hasBracket) return line.length === 1 ? 'factored' : hasPair(line) ? 'either' : 'bracket';
  return hasPair(line) ? 'pair' : 'done';
}
