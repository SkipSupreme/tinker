/**
 * Reads a number the way a person writes one, and grades it. The browser and
 * the server both use this, so they can never disagree about an answer.
 *
 * It accepts 0.75, .75, 0,75, 3/4, 1 1/2, 75%, 1,000, -2, 1e-3, 5×10^-3, π/2
 * and √3/2. It does no arithmetic: typing the question back ("2 + 3 × 4") is
 * not an answer to it.
 */
export interface TypedNumber {
  value: number;
  /** Written with a % sign. `value` is still the number in front of it. */
  percent: boolean;
  /** Digits after the point, or null when it was not written as a decimal. */
  decimals: number | null;
}

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';

function normalize(raw: string): string {
  return raw
    .trim()
    .replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (run) => '^' + [...run].map((c) => (c === '⁻' ? '-' : SUPERSCRIPT.indexOf(c))).join(''))
    // Phones turn 1/2 into ½, and 1½ would otherwise unfold to 11/2.
    .replace(/(\d)([¼-¾⅐-⅞])/g, '$1 $2')
    .normalize('NFKD')
    .replace(/[−–—]/g, '-')
    .replace(/⁄/g, '/');
}

class Scanner {
  readonly text: string;
  at = 0;
  constructor(text: string) {
    this.text = text;
  }
  spaces(): boolean {
    const from = this.at;
    while (this.text[this.at] === ' ') this.at++;
    return this.at > from;
  }
  /** Consumes the first of these tokens that comes next. If none does, nothing moves. */
  take(...tokens: string[]): string | null {
    const from = this.at;
    this.spaces();
    const rest = this.text.slice(this.at).toLowerCase();
    const hit = tokens.find((t) => rest.startsWith(t));
    this.at = hit ? this.at + hit.length : from;
    return hit ?? null;
  }
  digits(): string {
    const from = this.at;
    while (/[0-9]/.test(this.text[this.at] ?? '')) this.at++;
    return this.text.slice(from, this.at);
  }
  done(): boolean {
    this.spaces();
    return this.at >= this.text.length;
  }
}

interface Plain {
  value: number;
  decimals: number;
}

/** 12, 1,000, 1,234.5, .75, 0,75, 1e-3, 5×10^-3, 10^-3 */
function plainNumber(s: Scanner): Plain | null {
  s.spaces();
  const start = s.at;
  let whole = s.digits();
  while (/^[1-9]\d{0,2}$/.test(whole.split(',')[0]) && /^,\d{3}(?!\d)/.test(s.text.slice(s.at))) {
    whole += s.text.slice(s.at, s.at + 4);
    s.at += 4;
  }
  let fraction = '';
  if (/^[.,]\d/.test(s.text.slice(s.at)) && !(whole.includes(',') && s.text[s.at] === ',')) {
    s.at++;
    fraction = s.digits();
  } else if (whole && s.text[s.at] === '.') s.at++;
  if (!whole && !fraction) {
    s.at = start;
    return null;
  }
  let value = Number(`${whole.replaceAll(',', '') || '0'}.${fraction || '0'}`);
  let decimals = fraction.length;

  const power = (): number | null => {
    const sign = s.take('-', '+');
    const digits = s.digits();
    return digits ? Number(`${sign === '-' ? '-' : ''}${digits}`) : null;
  };
  const beforePower = s.at;
  if (/^e[-+]?\d/i.test(s.text.slice(s.at))) {
    s.at++;
    value *= 10 ** power()!;
    decimals = 0;
  } else if (value === 10 && s.take('^')) {
    const p = power();
    if (p === null) return null;
    value = 10 ** p;
  } else if (s.take('×', 'x', '*', '·')) {
    if (s.take('10') && s.take('^')) {
      const p = power();
      if (p === null) return null;
      value *= 10 ** p;
      decimals = 0;
    } else s.at = beforePower;
  }
  return { value, decimals };
}

/** π, e, √3, sqrt(2) */
function symbol(s: Scanner): number | null {
  const constant = s.take('π', 'pi', 'τ', 'tau', 'e');
  if (constant) return constant === 'e' ? Math.E : constant === 'π' || constant === 'pi' ? Math.PI : 2 * Math.PI;
  if (!s.take('√', 'sqrt')) return null;
  const open = s.take('(');
  const under = plainNumber(s)?.value ?? symbol(s);
  if (under === null || (open && !s.take(')'))) return null;
  return Math.sqrt(under);
}

/** One side of a fraction: 3, 2π, √3, (2√3) */
function term(s: Scanner): { value: number; decimals: number | null } | null {
  if (s.take('(')) {
    const minus = s.take('-', '+') === '-';
    const inner = term(s);
    return inner && s.take(')') ? { value: minus ? -inner.value : inner.value, decimals: null } : null;
  }
  const number = plainNumber(s);
  s.take('*', '·');
  const constant = symbol(s);
  if (number === null && constant === null) return null;
  return { value: (number?.value ?? 1) * (constant ?? 1), decimals: constant === null ? number!.decimals : null };
}

export function readNumber(raw: string): TypedNumber | null {
  // "x = 3" answers "what is x?".
  const s = new Scanner(normalize(raw).replace(/^[a-z]\s*=\s*/i, ''));
  const minus = s.take('-', '+') === '-';
  const first = term(s);
  if (!first) return null;
  let { value, decimals } = first;

  const afterFirst = s.at;
  if (Number.isInteger(value) && s.spaces()) {
    // A mixed number, 1 1/2.
    const top = s.digits();
    if (top && s.take('/')) {
      const bottom = s.digits();
      if (!bottom) return null;
      value += Number(top) / Number(bottom);
      decimals = null;
    } else s.at = afterFirst;
  }
  if (s.take('/')) {
    const flip = s.take('-', '+') === '-';
    const bottom = term(s);
    if (!bottom) return null;
    value /= flip ? -bottom.value : bottom.value;
    decimals = null;
  }
  const percent = s.take('%') !== null;
  s.take('°');
  if (!s.done() || !Number.isFinite(value)) return null;
  return { value: minus ? -value : value, percent, decimals };
}

/** How far off still counts, unless the question says otherwise. */
export const DEFAULT_TOLERANCE = 0.01;

export type Grade =
  | 'right'
  /** The right answer, rounded harder than the question allows. */
  | 'rounded'
  | 'close'
  | 'wrong-sign'
  | 'upside-down'
  | 'as-percent'
  | 'wrong'
  | 'unreadable';

const significantDigits = (value: number, decimals: number) =>
  Math.abs(value) === 0 ? 0 : Math.max(0, Math.floor(Math.log10(Math.abs(value))) + 1 + decimals);

export function gradeNumber(raw: string, answer: number, tolerance: number): Grade {
  const typed = readNumber(raw);
  if (!typed) return 'unreadable';
  const slack = Math.max(tolerance, 1e-9 * Math.max(1, Math.abs(answer)));
  const near = (a: number, b: number) => Math.abs(a - b) <= slack;
  const { value, percent, decimals } = typed;

  if (near(value, answer) || (percent && near(value / 100, answer))) return 'right';
  if (decimals && Number(answer.toFixed(decimals)) === value) {
    if (significantDigits(value, decimals) >= 3) return 'right';
    if (significantDigits(value, decimals) >= 2) return 'rounded';
  }
  if (tolerance > 0 && Math.abs(value - answer) < 5 * tolerance) return 'close';
  if (answer !== 0 && near(value, -answer)) return 'wrong-sign';
  if (answer !== 0 && value !== 0 && Math.abs(answer) !== 1 && near(1 / value, answer)) return 'upside-down';
  if (!percent && answer !== 0 && near(value / 100, answer)) return 'as-percent';
  return 'wrong';
}
