/**
 * Shared by widgets in many modules. tidy, frac, term and sum write LaTeX the
 * way a person writes algebra: no 1x, no + -3, no -0.
 */
import type { Vec2 } from 'svelte-mafs';

export type Fraction = [top: number, bottom: number];

export const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

/** The same fraction with nothing left to divide out, and any minus sign on top. */
export function lowest(top: number, bottom: number): Fraction {
  const shared = gcd(top, bottom) * Math.sign(bottom);
  // Adding 0 turns −0 into 0.
  return [top / shared + 0, bottom / shared];
}

/** At most this many decimals, and no zeros hanging off the end. */
export const tidy = (n: number, digits = 2): string => String(Number(n.toFixed(digits)));

/** The same for ordinary text, where a hyphen is too short for a minus sign. */
export const plain = (n: number): string => tidy(n).replace('-', '−');

/** For a screen reader, which may leave a hyphen out. */
export const spoken = (n: number | string): string => String(n).replace('-', 'negative ');

/** What comes after a sign gets brackets if it's negative: 3 - (-2). */
export const inBrackets = (n: number | string): string => (['-', '−'].includes(String(n)[0]) ? `(${n})` : String(n));

/** top/bottom in lowest terms, for whole numbers. */
export function frac(top: number, bottom: number): string {
  const [t, b] = lowest(top, bottom);
  if (b === 1) return String(t);
  return `${t < 0 ? '-' : ''}\\tfrac{${Math.abs(t)}}{${b}}`;
}

/** Whether top ÷ bottom never ends as a decimal. It ends if the bottom number is made of twos and fives. */
export function goesOn(top: number, bottom: number): boolean {
  let [, rest] = lowest(top, bottom);
  for (const n of [2, 5]) while (rest % n === 0) rest /= n;
  return rest !== 1;
}

/** Cut short after this many decimals. The … says there were more. */
export const cutOff = (n: number, places = 4): string => `${(Math.trunc(n * 10 ** places) / 10 ** places).toFixed(places)}…`;

/** top ÷ bottom as a decimal, in full if it ends and cut off if it doesn't. */
export const decimal = (top: number, bottom: number, places = 4): string =>
  goesOn(top, bottom) ? cutOff(top / bottom, places) : String(top / bottom);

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
