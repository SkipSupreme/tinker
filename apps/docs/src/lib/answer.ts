/**
 * Reads a number the way a person writes one, and grades it. The browser and
 * the server both use this, so they can never disagree about an answer.
 *
 * It accepts 0.75, .75, 0,75, 3/4, 1 1/2, 75%, 1,000, 1 000, -2, 1e-3, 5×10^-3,
 * π/2 and √3/2. It does no arithmetic: typing the question back ("2 + 3 × 4") is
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

/** 1,835 is one thousand or nearly two, depending on where someone went to school. */
type Comma = 'thousands' | 'decimal';

class Scanner {
  readonly text: string;
  readonly comma: Comma;
  at = 0;
  constructor(text: string, comma: Comma) {
    this.text = text;
    this.comma = comma;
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
  /** The next three digits of a number written in groups, if `mark` comes before them. */
  group(mark: ',' | ' '): string {
    const from = this.at;
    if (this.text[from] !== mark) return '';
    this.at++;
    const three = this.digits();
    // 1 100/200 is a mixed number.
    if (three.length === 3 && !(mark === ' ' && this.take('/'))) return three;
    this.at = from;
    return '';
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

/** 12, 1,000, 1 000, 1,234.5, .75, 0,75, 1e-3, 5×10^-3, 10^-3 */
function plainNumber(s: Scanner): Plain | null {
  s.spaces();
  const start = s.at;
  let whole = s.digits();
  let commas = false;
  if (/^[1-9]\d{0,2}$/.test(whole)) {
    const mark = s.text[s.at] === ' ' ? ' ' : ',';
    for (let three = ''; (mark === ' ' || s.comma === 'thousands') && (three = s.group(mark)); commas = mark === ',') whole += three;
  }
  let fraction = '';
  if (/^[.,]\d/.test(s.text.slice(s.at)) && !(commas && s.text[s.at] === ',')) {
    s.at++;
    fraction = s.digits();
  } else if (whole && s.text[s.at] === '.') s.at++;
  if (!whole && !fraction) {
    s.at = start;
    return null;
  }
  const value = Number(`${whole || '0'}.${fraction || '0'}`);
  const decimals = fraction.length;

  const power = (): number | null => {
    const sign = s.take('-', '+');
    const digits = s.digits();
    return digits ? Number(`${sign === '-' ? '-' : ''}${digits}`) : null;
  };
  /** 1.5e-3 is 0.0015, so a power of ten moves the last decimal too. */
  const timesTenTo = (n: number, p: number | null): Plain | null =>
    p === null ? null : { value: n * 10 ** p, decimals: Math.max(0, decimals - p) };
  const beforePower = s.at;
  if (/^e[-+]?\d/i.test(s.text.slice(s.at))) {
    s.at++;
    return timesTenTo(value, power());
  }
  if (value === 10 && s.take('^')) return timesTenTo(1, power());
  if (s.take('×', 'x', '*', '·') && s.take('10') && s.take('^')) return timesTenTo(value, power());
  s.at = beforePower;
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

export function readNumber(raw: string, comma: Comma = 'thousands'): TypedNumber | null {
  // "x = 3" answers "what is x?".
  const s = new Scanner(normalize(raw).replace(/^[a-z]\s*=\s*/i, ''), comma);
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

/** Whether `value`, written with this many decimals, is `exact` rounded. From the middle, either way will do. */
const isRounding = (value: number, decimals: number, exact: number) => Math.abs(value - exact) <= 0.5 * 10 ** -decimals + 1e-9;

function grade({ value, percent, decimals }: TypedNumber, answer: number, tolerance: number): Grade {
  // The last bit keeps 3.1 within 0.1 of 3, which floating point denies.
  const slack = tolerance + 1e-9 * Math.max(1, Math.abs(answer));
  const near = (a: number, b: number) => Math.abs(a - b) <= slack;
  // 75% is 0.75. When the answer is over 1 it can also be a percentage itself.
  const isFraction = percent && Math.abs(answer) <= 1;
  const typed = isFraction ? value / 100 : value;
  const places = decimals && (isFraction ? decimals + 2 : decimals);

  if (near(typed, answer) || (percent && near(value / 100, answer))) return 'right';
  if (places && isRounding(typed, places, answer)) {
    if (significantDigits(typed, places) >= 3) return 'right';
    if (significantDigits(typed, places) >= 2) return 'rounded';
  }
  if (answer !== 0 && near(typed, -answer)) return 'wrong-sign';
  if (answer !== 0 && typed !== 0 && Math.abs(answer) !== 1 && near(1 / typed, answer)) return 'upside-down';
  if (!percent && answer !== 0 && near(typed / 100, answer)) return 'as-percent';
  // Counting one too many has nothing to do with rounding.
  const isCount = tolerance < 1 && Number.isInteger(answer) && Number.isInteger(typed);
  if (!isCount && Math.abs(typed - answer) < 5 * tolerance) return 'close';
  return 'wrong';
}

export function gradeNumber(raw: string, answer: number, tolerance: number): Grade {
  const typed = readNumber(raw);
  if (!typed) return 'unreadable';
  const usual = grade(typed, answer, tolerance);
  if (usual === 'right') return usual;
  const other = readNumber(raw, 'decimal');
  // 1,000 is never a careful way to write 1.
  return other && !Number.isInteger(other.value) && grade(other, answer, tolerance) === 'right' ? 'right' : usual;
}

/**
 * Which of the mistakes the author wrote a reply for this is, or null. It never
 * takes a near miss of the answer for one.
 */
export function findMistake(raw: string, answer: number, tolerance: number, known: readonly number[]): number | null {
  const typed = readNumber(raw);
  if (!typed) return null;
  const off = (from: number) => Math.abs(typed.value - from);
  const matches = known.filter((mistake) => {
    // However loose the question is, 0 is not a way to write 0.0078.
    const slack = Math.min(tolerance, Math.abs(mistake) / 20);
    const rounded = typed.decimals !== null && isRounding(typed.value, typed.decimals, mistake) && significantDigits(typed.value, typed.decimals) >= 2;
    return (rounded || gradeNumber(raw, mistake, slack) === 'right') && off(mistake) <= off(answer);
  });
  return matches.sort((a, b) => off(a) - off(b))[0] ?? null;
}
