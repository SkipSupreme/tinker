/**
 * Reads a number the way a person writes one, and grades it. The browser and
 * the server both use this, so they can never disagree about an answer.
 *
 * It accepts 0.75, .75, 0,75, 3/4, (3/4), 1 1/2, 75%, 1,000, 1 000, -2, 1e-3,
 * 5×10^-3, 5*10**-3, 124M, 1.5 million, π/2, √3/2 and e². "x = 3" and "≈ 3" are 3.
 * Where the answer is an approximation it is a calculator too, so "-ln(0.13)" and
 * "99/(99 + 999)" will do. Everywhere else typing the question back ("2 + 3 × 4")
 * is not an answer to it. Units are not accepted, because 3 bits and 3 nats are
 * different answers, but the reply says that the number alone will do.
 */
export interface TypedNumber {
  /** 75% is 0.75. */
  value: number;
  /** Written with a % sign. */
  percent: boolean;
  /** Digits after the point in `value`, or null when it was not written as a decimal. */
  decimals: number | null;
}

/** Nobody types a longer number. The server reads these too, and a thousand brackets in brackets take seconds. */
export const LONGEST_ANSWER = 64;

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** 2²³ is 2^23. */
export const spellOutPowers = (text: string): string =>
  text.replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (run) => '^' + [...run].map((c) => (c === '⁻' ? '-' : SUPERSCRIPT.indexOf(c))).join(''));

function normalize(raw: string): string {
  return spellOutPowers(raw.trim())
    // Some keyboards turn 1/2 into ½, and 1½ would otherwise unfold to 11/2.
    .replace(/(\d)([¼-¾⅐-⅞])/g, '$1 $2')
    .normalize('NFKD')
    .replace(/[−–—]/g, '-')
    .replace(/[⁄÷]/g, '/')
    .replace(/⋅/g, '·')
    .replace(/’/g, "'")
    // "x = 3" answers "what is x?", and "16×" answers "how many times as many?".
    .replace(/^.*[=≈~]/s, '')
    .replace(/(\d)\s*(×|times)$/i, '$1')
    // The end of a sentence.
    .replace(/(.)\.$/s, '$1');
}

/** The ± button. The sign belongs to the number, so "x = 3" becomes "x = -3". */
export function flipSign(raw: string): string {
  const [, before, sign, number] = raw.trim().match(/^(.*[=≈~]\s*)?([-−–—+]?)(.*)$/s)!;
  return `${before ?? ''}${sign && sign !== '+' ? '' : '-'}${number}`;
}

/** What the signs mean that not everybody uses in the same way. */
interface Habits {
  /** 1,835 is one thousand or nearly two, depending on where someone went to school. So is 1.835. */
  marks: '1,234.5' | '1.234,5';
  /** 3/4π is three quarters of π to some, and 3 over 4π to others. */
  slash: 'whole term' | 'next number';
  /** Base e in this course and in most code, and base 10 on a calculator. Only calculations have one. */
  log?: 'e' | '10';
}
const HABITS: readonly Habits[] = [
  { marks: '1,234.5', slash: 'whole term' },
  { marks: '1,234.5', slash: 'next number' },
  { marks: '1.234,5', slash: 'whole term' },
  { marks: '1.234,5', slash: 'next number' },
];

const CALCULATING: readonly Habits[] = HABITS.filter((h) => h.slash === 'whole term').flatMap((h) => [{ ...h, log: 'e' }, { ...h, log: '10' }]);

class Scanner {
  readonly text: string;
  readonly habits: Habits;
  private readonly lower: string;
  at = 0;
  constructor(text: string, habits: Habits) {
    this.text = text;
    this.lower = text.toLowerCase();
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
    const hit = tokens.find((t) => this.lower.startsWith(t, this.at));
    this.at = hit ? this.at + hit.length : from;
    return hit ?? null;
  }
  digits(): string {
    const from = this.at;
    while (/[0-9]/.test(this.text[this.at] ?? '')) this.at++;
    return this.text.slice(from, this.at);
  }
  /** The next three digits of a number written in groups, if `mark` comes before them. */
  group(mark: string): string {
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

/** 12, 1,000, 1 000, 1'000, 1_000, 1,234.5, .75, 0,75 */
function digitsAndMarks(s: Scanner): { value: number; decimals: number } | null {
  s.spaces();
  const start = s.at;
  const european = s.habits.marks === '1.234,5';
  let whole = s.digits();
  let between = '';
  const next = s.text[s.at];
  if (/^[1-9]\d{0,2}$/.test(whole) && [european ? '.' : ',', ' ', "'", '_'].includes(next)) {
    for (let three = ''; (three = s.group(next)); between = next) whole += three;
  }
  let fraction = '';
  const mark = s.text[s.at];
  if (/^[.,]\d/.test(s.text.slice(s.at, s.at + 2)) && mark !== between) {
    s.at++;
    fraction = s.digits();
    // 1,000 is never a careful way to write 1.
    if (mark === ',' && european && fraction === '000') {
      s.at = start;
      return null;
    }
  } else if (whole && mark === '.') s.at++;
  if (!whole && !fraction) {
    s.at = start;
    return null;
  }
  return { value: Number(`${whole || '0'}.${fraction || '0'}`), decimals: fraction.length };
}

/** Behind a number. A small m or b could be anything, so only the capitals count. */
const SIZES: readonly [RegExp, number][] = [
  [/^ ?([kK]|thousand)(?![\p{L}\d])/iu, 3],
  [/^ ?(M|[mM]illion)(?![\p{L}\d])/u, 6],
  [/^ ?(B|[bB]illion)(?![\p{L}\d])/u, 9],
];

/** Digits and marks, and then perhaps a power of ten: 1e-3, 5×10^-3, 10^-3, 124M, 1.5 million */
function plainNumber(s: Scanner): Part | null {
  const number = digitsAndMarks(s);
  if (!number) return null;
  /** 1.5e-3 is 0.0015, so a power of ten moves the last decimal too. */
  const timesTenTo = ({ value, decimals }: { value: number; decimals: number }, p: number | null): Part | null =>
    p === null ? null : { value: value * 10 ** p, decimals: Number.isInteger(p) ? Math.max(0, decimals - p) : null };

  const after = s.at;
  if (/^e[-+]?\d/i.test(s.text.slice(s.at, s.at + 3))) {
    s.at++;
    return timesTenTo(number, exponent(s));
  }
  if (number.value === 10 && s.take('^', '**')) return timesTenTo({ value: 1, decimals: 0 }, exponent(s));
  if (s.take('×', 'x', '*', '·') && s.take('10') && s.take('^', '**')) return timesTenTo(number, exponent(s));
  s.at = after;
  for (const [word, power] of SIZES) {
    const size = s.text.slice(s.at).match(word);
    if (!size) continue;
    s.at += size[0].length;
    return timesTenTo(number, power);
  }
  return number;
}

const CONSTANTS: Record<string, number> = { π: Math.PI, pi: Math.PI, τ: 2 * Math.PI, tau: 2 * Math.PI, e: Math.E };

/** What comes after a ^, whatever is in front of it: 2, -1 or (1/2). */
function exponent(s: Scanner): number | null {
  const minus = s.take('-', '+') === '-';
  const size = (brackets(s) ?? digitsAndMarks(s))?.value ?? null;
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
      return { value: minus ? -value : value, decimals: null };
    }
    s.at = afterFirst;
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

/** The longest name first, or log2 would be a log and a 2. */
const FUNCTIONS: Record<string, (x: number, habits: Habits) => number> = {
  log10: Math.log10,
  log2: Math.log2,
  log: (x, { log }) => (log === '10' ? Math.log10(x) : Math.log(x)),
  ln: Math.log,
  exp: Math.exp,
  sqrt: Math.sqrt,
  '√': Math.sqrt,
  tanh: Math.tanh,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
};

/**
 * Calculations, read as Python and a calculator read them: powers first, then × and /
 * from left to right, then + and -. So -2^2 is -4, and 1/2*3 is 1.5.
 */
function total(s: Scanner): number | null {
  let value = productOf(s);
  for (let sign: string | null; value !== null && (sign = s.take('+', '-')); ) {
    const next = productOf(s);
    value = next === null ? null : sign === '+' ? value + next : value - next;
  }
  return value;
}
function productOf(s: Scanner): number | null {
  let value = power(s);
  while (value !== null) {
    const sign = s.take('×', '*', '·', 'x', '/');
    // 2ln(3) and 3(4 + 5) are products as well.
    if (!sign && !/^ *[(√\p{L}]/u.test(s.text.slice(s.at))) return value;
    const next = power(s);
    value = next === null ? null : sign === '/' ? value / next : value * next;
  }
  return null;
}
function power(s: Scanner): number | null {
  const minus = s.take('-', '+') === '-';
  let value = piece(s);
  if (value !== null && s.take('^', '**')) {
    const by = power(s);
    value = by === null ? null : value ** by;
  }
  return value !== null && minus ? -value : value;
}
/** A number, π, a pair of brackets, or a function of one of these. */
function piece(s: Scanner): number | null {
  const name = s.take(...Object.keys(FUNCTIONS));
  if (name) {
    // Without brackets, ln 3^2 is the logarithm of 9.
    const x = name === '√' || /^ *\(/.test(s.text.slice(s.at)) ? piece(s) : power(s);
    return x === null ? null : FUNCTIONS[name](x, s.habits);
  }
  if (s.take('(')) {
    const inside = total(s);
    return s.take(')') ? inside : null;
  }
  const constant = s.take(...Object.keys(CONSTANTS));
  if (constant) return CONSTANTS[constant];
  let value = digitsAndMarks(s)?.value ?? null;
  if (value !== null && /^e[-+]?\d/i.test(s.text.slice(s.at, s.at + 3))) {
    s.at++;
    value *= 10 ** exponent(s)!;
  }
  return value !== null && s.take('%') ? value / 100 : value;
}

/** Every number this could be, the likeliest first. */
function readings(raw: string): TypedNumber[] {
  if (raw.length > LONGEST_ANSWER) return [];
  const text = normalize(raw);
  return HABITS.flatMap((habits) => read(text, habits) ?? []);
}
/** Everything it could come to, when it is a calculation and not a number. */
function results(raw: string): TypedNumber[] {
  if (raw.length > LONGEST_ANSWER || readings(raw).length > 0) return [];
  const text = normalize(raw);
  return CALCULATING.flatMap((habits) => {
    const s = new Scanner(text, habits);
    const value = total(s);
    return value !== null && s.done() && Number.isFinite(value) ? [{ value, percent: false, decimals: null }] : [];
  });
}
/** 3 bits, 45° and 2x start with a number. */
function hasWordsBehindIt(raw: string): boolean {
  if (raw.length > LONGEST_ANSWER) return false;
  const s = new Scanner(normalize(raw), HABITS[0]);
  return signed(s) !== null && /^\s*[\p{L}°]/u.test(s.text.slice(s.at));
}
export const readNumber = (raw: string): TypedNumber | null => readings(raw)[0] ?? null;

/** What counts as right. */
export interface Target {
  answer: number;
  /** How far off still counts. Zero unless the answer is an approximation. */
  tolerance: number;
  /** The question asks for a percentage, so `answer` is 37.5 where 37.5% is meant. */
  percent?: boolean;
  /** The box calculates. */
  calculator?: boolean;
  /** Wrong answers the author has a reply for. */
  mistakes?: readonly number[];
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
  /** The right digits, and the point is in the wrong place. */
  | 'shifted'
  /** A number with something behind it, such as a unit. */
  | 'has-words'
  /** Something that still has to be worked out, where the box doesn't do that. */
  | 'calculation'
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
  const { answer, tolerance, mistakes = [] } = target;
  const part = inUnitsOf(typed, target);
  // 0.9999 to three digits is 1.00. But when 1 is a mistake with a reply of its own, that's what it is.
  const digits = mistakes.some((m) => equal(part.value, m)) ? 0 : digitsRight(part, answer);
  if (equal(part.value, answer, tolerance) || digits >= 3) return 'right';
  if (digits === 2) return 'rounded';
  /** It is this other number, or a fair rounding of it. Next to 1, a number and one over it are nearly the same. */
  const isReally = (other: number, scale = 1) =>
    Math.abs(part.value - other) < Math.abs(part.value - answer) &&
    (equal(part.value, other, Math.min(tolerance * scale, Math.abs(other) / 20)) || digitsRight(part, other) >= 2);
  if (answer !== 0) {
    if (isReally(-answer)) return 'wrong-sign';
    if (Math.abs(answer) !== 1 && isReally(1 / answer)) return 'upside-down';
    if (Math.abs(answer) <= 1 && !typed.percent && !target.percent && isReally(answer * 100, 100)) return 'as-percent';
    const places = Math.round(Math.log10(Math.abs(part.value / answer)));
    // 30 for 3 is a different number and not a slip of the point. And in 0.75% for 0.75 it's the sign that's wrong.
    const canSlip = Number(answer.toPrecision(1)) !== Number(answer.toPrecision(2)) && (!typed.percent || target.percent);
    if (canSlip && places !== 0 && Math.abs(places) <= 6 && isReally(answer * 10 ** places, 10 ** places)) return 'shifted';
  }
  // Counting one too many has nothing to do with rounding.
  const isCount = tolerance < 1 && Number.isInteger(answer) && Number.isInteger(part.value);
  if (!isCount && equal(part.value, answer, Math.max(5 * tolerance, Math.abs(answer) / 100))) return 'close';
  return 'wrong';
}

/** What there is most to say about comes first. */
const BEST_FIRST = ['right', 'rounded', 'close', 'wrong-sign', 'upside-down', 'as-percent', 'shifted', 'wrong'] as const;

/** What the box makes of it. */
const readingsFor = (raw: string, { calculator }: Target): TypedNumber[] => [...readings(raw), ...(calculator ? results(raw) : [])];

/** The best that can be said about any reading of it, so nobody is worse off for their decimal comma. */
export function gradeNumber(raw: string, target: Target): Grade {
  const grades = readingsFor(raw, target).map((typed) => grade(typed, target));
  return BEST_FIRST.find((g) => grades.includes(g)) ?? (hasWordsBehindIt(raw) ? 'has-words' : results(raw).length > 0 ? 'calculation' : 'unreadable');
}
/** What a calculation comes to, in the reading that got the grade. Null when a number was typed. */
export function resultOf(raw: string, target: Target): number | null {
  const all = target.calculator ? results(raw) : [];
  const best = gradeNumber(raw, target);
  return (all.find((typed) => grade(typed, target) === best) ?? null)?.value ?? null;
}

/**
 * Which of the mistakes the author wrote a reply for this is, or null. It never
 * takes a near miss of the answer for one.
 */
export function findMistake(raw: string, target: Target, known: readonly number[] = target.mistakes ?? []): number | null {
  for (const typed of readingsFor(raw, target)) {
    const part = inUnitsOf(typed, target);
    const off = (from: number) => Math.abs(part.value - from);
    const matches = known.filter((mistake) => {
      // However loose the question is, 0 is not a way to write 0.0078.
      const slack = Math.min(target.tolerance, Math.abs(mistake) / 20);
      return (equal(part.value, mistake, slack) || digitsRight(part, mistake) >= 2) && off(mistake) <= off(target.answer);
    });
    if (matches.length) return matches.sort((a, b) => off(a) - off(b))[0];
  }
  return null;
}
