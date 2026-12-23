/**
 * Reads a number the way a person writes one, and grades it. The browser and
 * the server both use this, so they can never disagree about an answer.
 *
 * It accepts 0.75, .75, 0,75, 3/4, (3/4), 1 1/2, 75%, 1,000, 1 000, -2, 1e-3,
 * 5×10^-3, π/2, √3/2 and e². It does no arithmetic: typing the question back
 * ("2 + 3 × 4", or "2^3") is not an answer to it.
 */
export interface TypedNumber {
  /** 75% is 0.75. */
  value: number;
  /** Written with a % sign. */
  percent: boolean;
  /** Digits after the point in `value`, or null when it was not written as a decimal. */
  decimals: number | null;
}

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** 2²³ is 2^23. */
export const spellOutPowers = (text: string): string =>
  text.replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (run) => '^' + [...run].map((c) => (c === '⁻' ? '-' : SUPERSCRIPT.indexOf(c))).join(''));

function normalize(raw: string): string {
  return spellOutPowers(raw.trim())
    // Phones turn 1/2 into ½, and 1½ would otherwise unfold to 11/2.
    .replace(/(\d)([¼-¾⅐-⅞])/g, '$1 $2')
    .normalize('NFKD')
    .replace(/[−–—]/g, '-')
    .replace(/⁄/g, '/');
}

/** What the signs mean that not everybody uses in the same way. */
interface Habits {
  /** 1,835 is one thousand or nearly two, depending on where someone went to school. */
  comma: 'thousands' | 'decimal';
  /** 3/4π is three quarters of π to some, and 3 over 4π to others. */
  slash: 'whole term' | 'next number';
}
const HABITS: readonly Habits[] = [
  { comma: 'thousands', slash: 'whole term' },
  { comma: 'thousands', slash: 'next number' },
  { comma: 'decimal', slash: 'whole term' },
  { comma: 'decimal', slash: 'next number' },
];

class Scanner {
  readonly text: string;
  readonly habits: Habits;
  at = 0;
  constructor(text: string, habits: Habits) {
    this.text = text;
    this.habits = habits;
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

interface Part {
  value: number;
  decimals: number | null;
}

/** 12, 1,000, 1 000, 1,234.5, .75, 0,75, 1e-3, 5×10^-3, 10^-3 */
function plainNumber(s: Scanner): { value: number; decimals: number } | null {
  s.spaces();
  const start = s.at;
  const { comma } = s.habits;
  let whole = s.digits();
  let commas = false;
  if (/^[1-9]\d{0,2}$/.test(whole)) {
    const mark = s.text[s.at] === ' ' ? ' ' : ',';
    for (let three = ''; (mark === ' ' || comma === 'thousands') && (three = s.group(mark)); commas = mark === ',') whole += three;
  }
  let fraction = '';
  if (/^[.,]\d/.test(s.text.slice(s.at)) && !(commas && s.text[s.at] === ',')) {
    const mark = s.text[s.at];
    s.at++;
    fraction = s.digits();
    // 1,000 is never a careful way to write 1.
    if (mark === ',' && comma === 'decimal' && fraction === '000') {
      s.at = start;
      return null;
    }
  } else if (whole && s.text[s.at] === '.') s.at++;
  if (!whole && !fraction) {
    s.at = start;
    return null;
  }
  const value = Number(`${whole || '0'}.${fraction || '0'}`);
  const decimals = fraction.length;

  const power = (): number | null => {
    const sign = s.take('-', '+');
    s.spaces();
    const digits = s.digits();
    return digits ? Number(`${sign === '-' ? '-' : ''}${digits}`) : null;
  };
  /** 1.5e-3 is 0.0015, so a power of ten moves the last decimal too. */
  const timesTenTo = (n: number, p: number | null) => (p === null ? null : { value: n * 10 ** p, decimals: Math.max(0, decimals - p) });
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

const CONSTANTS: Record<string, number> = { π: Math.PI, pi: Math.PI, τ: 2 * Math.PI, tau: 2 * Math.PI, e: Math.E };

/** What comes after a ^: 2, -1 or (1/2). */
function exponent(s: Scanner): number | null {
  const minus = s.take('-', '+') === '-';
  const size = (brackets(s) ?? plainNumber(s))?.value ?? null;
  return size === null ? null : minus ? -size : size;
}

/** π, e, e², √3, sqrt(2) */
function symbol(s: Scanner): number | null {
  const constant = s.take(...Object.keys(CONSTANTS));
  if (constant) {
    if (!s.take('^', '**')) return CONSTANTS[constant];
    const power = exponent(s);
    return power === null ? null : CONSTANTS[constant] ** power;
  }
  if (!s.take('√', 'sqrt')) return null;
  const open = s.take('(');
  const under = plainNumber(s)?.value ?? symbol(s);
  if (under === null || (open && !s.take(')'))) return null;
  return Math.sqrt(under);
}

/** 3, √3, 2π or 2·π. A · with nothing after it is not finished. */
function product(s: Scanner): { number: Part | null; constant: number | null } | null {
  const number = plainNumber(s);
  const times = number !== null && s.take('*', '·', '×') !== null;
  const constant = symbol(s);
  return constant === null && (times || number === null) ? null : { number, constant };
}

function brackets(s: Scanner): Part | null {
  const from = s.at;
  const inside = s.take('(') ? signed(s) : null;
  if (inside && s.take(')')) return inside;
  s.at = from;
  return null;
}

/** Anything in brackets, or a product. */
function term(s: Scanner): Part | null {
  const inside = brackets(s);
  if (inside) return inside;
  const found = product(s);
  if (!found) return null;
  const { number, constant } = found;
  return constant === null ? number : { value: (number?.value ?? 1) * constant, decimals: null };
}

/** What comes after the slash, as something to divide by. */
function divisor(s: Scanner): number | null {
  const minus = s.take('-', '+') === '-';
  const from = s.at;
  let value = term(s)?.value ?? null;
  if (s.habits.slash === 'next number' && s.text[from] !== '(') {
    s.at = from;
    const { number, constant } = product(s) ?? {};
    if (number && constant) value = number.value / constant;
  }
  return value === null ? null : minus ? -value : value;
}

/** A sign, then 1 1/2, 3/4, 2π/3 or a single term. */
function signed(s: Scanner): Part | null {
  const minus = s.take('-', '+') === '-';
  const first = term(s);
  if (!first) return null;
  let { value, decimals } = first;

  const afterFirst = s.at;
  if (Number.isInteger(value) && s.spaces()) {
    const top = s.digits();
    if (top && s.take('/')) {
      s.spaces();
      const bottom = s.digits();
      if (!bottom) return null;
      value += Number(top) / Number(bottom);
      decimals = null;
    } else s.at = afterFirst;
  }
  if (s.take('/')) {
    const bottom = divisor(s);
    if (bottom === null) return null;
    value /= bottom;
    decimals = null;
  }
  return { value: minus ? -value : value, decimals };
}

function read(text: string, habits: Habits): TypedNumber | null {
  const s = new Scanner(text, habits);
  const number = signed(s);
  if (!number) return null;
  const percent = s.take('%') !== null;
  const value = percent ? number.value / 100 : number.value;
  if (!s.done() || !Number.isFinite(value)) return null;
  return { value, percent, decimals: number.decimals === null ? null : number.decimals + (percent ? 2 : 0) };
}

/** Every number this could be, the likeliest first. */
function readings(raw: string): TypedNumber[] {
  // "x = 3" answers "what is x?".
  const text = normalize(raw).replace(/^[a-z]\s*=\s*/i, '');
  return HABITS.flatMap((habits) => read(text, habits) ?? []);
}
export const readNumber = (raw: string): TypedNumber | null => readings(raw)[0] ?? null;

/** What counts as right. */
export interface Target {
  answer: number;
  /** How far off still counts. Zero unless the answer is an approximation. */
  tolerance: number;
  /** The question asks for a percentage, so `answer` is 37.5 where 37.5% is meant. */
  percent?: boolean;
}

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

/** What was typed, in the units of the question. */
const inUnitsOf = (typed: TypedNumber, { percent }: Target): Part =>
  percent && typed.percent ? { value: typed.value * 100, decimals: typed.decimals && Math.max(0, typed.decimals - 2) } : typed;

/** Floating point has a last bit of its own opinion. */
const equal = (a: number, b: number, slack = 0) => Math.abs(a - b) <= slack + 1e-9 * Math.max(1, Math.abs(b));

/** How many digits it is `exact` rounded to, or 0 when it isn't. From the middle, either way will do. */
function digitsRight({ value, decimals }: Part, exact: number): number {
  if (!decimals || value === 0 || !equal(value, exact, 0.5 * 10 ** -decimals)) return 0;
  return Math.max(0, Math.floor(Math.log10(Math.abs(value))) + 1 + decimals);
}

function grade(typed: TypedNumber, target: Target): Grade {
  const { answer, tolerance } = target;
  const part = inUnitsOf(typed, target);
  const digits = digitsRight(part, answer);
  if (equal(part.value, answer, tolerance) || digits >= 3) return 'right';
  if (digits === 2) return 'rounded';
  /** It is this other number, or a fair rounding of it. */
  const isReally = (other: number) => equal(part.value, other, Math.min(tolerance, Math.abs(other) / 20)) || digitsRight(part, other) >= 2;
  if (answer !== 0) {
    if (isReally(-answer)) return 'wrong-sign';
    if (Math.abs(answer) !== 1 && isReally(1 / answer)) return 'upside-down';
    if (Math.abs(answer) <= 1 && !typed.percent && !target.percent && isReally(answer * 100)) return 'as-percent';
  }
  // Counting one too many has nothing to do with rounding.
  const isCount = tolerance < 1 && Number.isInteger(answer) && Number.isInteger(part.value);
  if (!isCount && equal(part.value, answer, Math.max(5 * tolerance, Math.abs(answer) / 100))) return 'close';
  return 'wrong';
}

export function gradeNumber(raw: string, target: Target): Grade {
  const [likeliest, ...others] = readings(raw);
  if (!likeliest) return 'unreadable';
  if (others.some((typed) => grade(typed, target) === 'right')) return 'right';
  return grade(likeliest, target);
}

/**
 * Which of the mistakes the author wrote a reply for this is, or null. It never
 * takes a near miss of the answer for one.
 */
export function findMistake(raw: string, target: Target, known: readonly number[]): number | null {
  const typed = readNumber(raw);
  if (!typed) return null;
  const part = inUnitsOf(typed, target);
  const off = (from: number) => Math.abs(part.value - from);
  const matches = known.filter((mistake) => {
    // However loose the question is, 0 is not a way to write 0.0078.
    const slack = Math.min(target.tolerance, Math.abs(mistake) / 20);
    return (equal(part.value, mistake, slack) || digitsRight(part, mistake) >= 2) && off(mistake) <= off(target.answer);
  });
  return matches.sort((a, b) => off(a) - off(b))[0] ?? null;
}
