/**
 * Shared by the module 1 and module 2 widgets. tidy, frac, term and sum write
 * LaTeX the way a person writes algebra: no 1x, no + -3, no -0.
 */
import type { Vec2 } from 'svelte-mafs';

export const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

/** At most this many decimals, and no zeros hanging off the end. */
export const tidy = (n: number, digits = 2): string => String(Number(n.toFixed(digits)));

/** The same for ordinary text, where a hyphen is too short for a minus sign. */
export const plain = (n: number): string => tidy(n).replace('-', '−');

/** top/bottom in lowest terms, for whole numbers. */
export function frac(top: number, bottom: number): string {
  const shared = gcd(top, bottom) * Math.sign(bottom);
  const [t, b] = [top / shared, bottom / shared];
  if (b === 1) return String(t);
  return `${t < 0 ? '-' : ''}\\tfrac{${Math.abs(t)}}{${b}}`;
}

/** A number in front of a letter. 1 and -1 are not written out, and 0 takes the letter with it. */
export function term(coef: string, letter: string): string {
  if (coef === '0') return '0';
  if (coef === '1') return letter;
  if (coef === '-1') return `-${letter}`;
  return coef + letter;
}

/** Adds up signed pieces: ['2x', '-y', '5'] is "2x - y + 5". Zeros are left out. */
export const sum = (...pieces: string[]): string =>
  pieces
    .filter((p) => p !== '0')
    .map((p, i) => (i === 0 ? p : p.startsWith('-') ? ` - ${p.slice(1)}` : ` + ${p}`))
    .join('') || '0';

/** A line at every whole number, to spread onto <Line.Segment>. The chart's own grid skips some. */
export function wholeGrid({ x, y }: { x: Vec2; y: Vec2 }): { point1: Vec2; point2: Vec2 }[] {
  const lines: { point1: Vec2; point2: Vec2 }[] = [];
  for (let n = Math.ceil(x[0]); n <= x[1]; n++) lines.push({ point1: [n, y[0]], point2: [n, y[1]] });
  for (let n = Math.ceil(y[0]); n <= y[1]; n++) lines.push({ point1: [x[0], n], point2: [x[1], n] });
  return lines;
}
