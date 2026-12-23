/**
 * A formula in words, for people who listen to the page. A browser leaves
 * formulas out when it works out what a button or a box is called, so without
 * this an option that is only a formula has no name.
 */
import katex from 'katex';
import type { MarkupNode } from './keep-together.ts';

/** A piece of KaTeX's own reading of a formula. */
interface Tex {
  type: string;
  mode: string;
  text?: string;
  /** What is inside, which for a few types is one node and for the rest a list. */
  body?: Tex | Tex[] | Tex[][];
  [part: string]: unknown;
}

const WORDS: Record<string, string> = {
  '+': 'plus', '-': 'minus', '*': 'star', '\\pm': 'plus or minus', '\\times': 'times', '\\cdot': 'dot', '\\odot': 'times, entry by entry,', '\\div': 'divided by', '/': 'over', '\\circ': 'after',
  '=': 'equals', '\\ne': 'is not', '\\neq': 'is not', '\\approx': 'is about', '\\sim': 'is drawn from', '\\equiv': 'is the same as', '\\propto': 'grows with',
  '<': 'is less than', '>': 'is more than', '\\lt': 'is less than', '\\gt': 'is more than', '\\le': 'is at most', '\\leq': 'is at most', '\\ge': 'is at least', '\\geq': 'is at least', '\\ll': 'is much less than', '\\gg': 'is much more than',
  '\\to': 'goes to', '\\rightarrow': 'goes to', '\\mapsto': 'becomes', '\\Rightarrow': 'so', '\\implies': 'so', '\\in': 'in', '\\cup': 'or', '\\cap': 'and', '\\mid': 'given', '\\|': 'double bar', '\\parallel': 'double bar',
  '(': 'open parenthesis', ')': 'close parenthesis', '[': 'open bracket', ']': 'close bracket', '\\{': 'open brace', '\\}': 'close brace', '\\lbrace': 'open brace', '\\rbrace': 'close brace', '\\lceil': 'open ceiling', '\\rceil': 'close ceiling', '\\lfloor': 'open floor', '\\rfloor': 'close floor',
  '|': 'given', '\\vert': 'given', '\\Vert': 'double bar',
  ',': 'comma', ';': 'semicolon', ':': 'colon', '.': 'point', '!': 'factorial', '?': 'question mark', '\\%': 'percent', '\\$': 'dollars', '\\#': 'number', '\\_': 'underscore', '\\&': 'and',
  '\\@cdots': 'and so on', '\\cdots': 'and so on', '\\ldots': 'and so on', '\\dots': 'and so on', '\\vdots': 'and so on', '\\ddots': 'and so on', '\\infty': 'infinity', '\\partial': 'partial', '\\nabla': 'the gradient of', '\\top': 'transpose', '\\prime': 'prime', '\\checkmark': 'check', '\\ell': 'l', 'ı': 'i', 'ȷ': 'j',
  '\\sum': 'the sum of', '\\prod': 'the product of', '\\int': 'the integral of', '\\lim': 'the limit of', '\\log': 'log', '\\ln': 'natural log', '\\exp': 'exp', '\\max': 'the largest', '\\min': 'the smallest', '\\det': 'determinant',
  '\\sin': 'sine', '\\cos': 'cosine', '\\tan': 'tangent', '\\arcsin': 'arc sine', '\\arccos': 'arc cosine', '\\arctan': 'arc tangent', '\\sinh': 'hyperbolic sine', '\\cosh': 'hyperbolic cosine', '\\tanh': 'hyperbolic tangent',
};
const GREEK = /^\\(?:var)?([A-Za-z]?(?:alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|chi|psi|omega|amma|elta|heta|ambda|i|igma|hi|si|mega))$/;
const ACCENTS: Record<string, string> = { '\\hat': 'hat', '\\widehat': 'hat', '\\bar': 'bar', '\\tilde': 'tilde', '\\vec': 'vector', '\\dot': 'dot' };
const POWERS: Record<string, string> = { '2': 'squared', '3': 'cubed', prime: 'prime', 'prime prime': 'double prime', after: 'degrees', transpose: 'transpose', T: 'transpose' };

/** Two of these are around something, and one alone means "given". */
const BARS: Record<string, string> = { '|': '|', '\\vert': '\\vert', '\\lvert': '\\rvert', '\\|': '\\|', '\\lVert': '\\rVert', '\\Vert': '\\Vert' };
/** These letters are functions here, so what is in the parenthesis after one isn't multiplied by it. */
const FUNCTION_LETTERS = /^([fghPHDL]|\\sigma)$/;
const NO_FUNCTION = /^\\(sum|prod|int|lim)$/;

const list = (part: unknown): Tex[] => (Array.isArray(part) ? part.flat() : part ? [part as Tex] : []);

const isDigit = (node: Tex) => node.type === 'textord' && /^[\d.]$/.test(node.text ?? '');
/** A sine, a log or a word like Var. */
const isNamed = (node?: Tex): boolean => {
  if (node?.type === 'supsub') return isNamed(list(node.base)[0]);
  return node?.type === 'operatorname' || node?.type === 'text' || (node?.type === 'op' && !NO_FUNCTION.test(String(node.name))) || (node?.type === 'font' && node.font === 'mathrm');
};
const isFunction = (node?: Tex): boolean => isNamed(node) || (node?.type === 'supsub' ? isFunction(list(node.base)[0]) : FUNCTION_LETTERS.test(node?.text ?? ''));
/** The comma in 10{,}000. */
const isThousands = (node: Tex) => node.type === 'ordgroup' && letters(list(node.body)) === ',';

function wordFor(text: string): string {
  if (/^[A-Za-z0-9]$/.test(text)) return text;
  if (WORDS[text]) return WORDS[text];
  const greek = GREEK.exec(text)?.[1];
  if (!greek) throw new Error(`lib/speak.ts has no word for ${text}`);
  return greek[0] === greek[0].toUpperCase() ? `capital ${greek.toLowerCase()}` : greek;
}

function sayAll(nodes: Tex[]): string {
  const out: string[] = [];
  for (let i = 0; i < nodes.length; i++) {
    // The digits of a number come one by one, and a power hangs on the last of them.
    let number = '';
    while (nodes[i] && (isDigit(nodes[i]) || (number && isThousands(nodes[i])))) number += letters([nodes[i++]]);
    const node = nodes[i];
    const base = list(node?.base);
    if (number && node?.type === 'supsub' && base.length === 1 && isDigit(base[0])) {
      out.push(withScripts(node, number + base[0].text));
      continue;
    }
    if (number) out.push(number);
    if (!node) break;
    const to = BARS[node.text ?? ''] ? nodes.findIndex((n, k) => k > i && n.text === BARS[node.text!]) : -1;
    if (to !== -1) {
      const inside = nodes.slice(i + 1, to);
      const words = sayAll(inside);
      out.push(`the ${/\\\||Vert/.test(node.text!) || inside.every((n) => n.font === 'mathbf') ? 'length' : 'absolute value'} of ${words}${isShort(words) ? '' : ', end of bars,'}`);
      i = to;
      continue;
    }
    // f(x) is "f of x". With more than that inside, the parentheses are said as well.
    const next = nodes[i + 1];
    const isProduct = node.text === '\\cdot' && [nodes[i - 1], next].some((n) => n && isDigit(n));
    out.push(isProduct ? 'times' : say(node));
    if (next?.text === '(' && isFunction(node)) {
      const end = closing(nodes, i + 1);
      const argument = end === -1 ? '' : sayAll(nodes.slice(i + 2, end));
      out.push('of');
      if (isShort(argument) || /^\S+ of \S+$/.test(argument)) {
        out.push(argument);
        i = end;
      }
    } else if (next && node.type !== 'text' && isNamed(node) && next.type !== 'atom') out.push('of');
  }
  return out.filter(Boolean).join(' ');
}

/** Where the parenthesis that opens at `from` closes. */
function closing(nodes: Tex[], from: number): number {
  let open = 0;
  return nodes.findIndex((node, i) => i >= from && (open += node.text === '(' ? 1 : node.text === ')' ? -1 : 0) === 0);
}

const letters = (nodes: Tex[]): string => nodes.map((n) => (n.text !== undefined ? (n.text === '~' ? ' ' : n.text) : letters(list(n.body)))).join('');
/** Anything longer gets an end, or nobody can hear where a root or a fraction stops. */
const isShort = (words: string) => /^((minus|partial|d|\d+) )?\S+( (squared|cubed|sub \S+))?( (comma|given) (minus )?\S+)*$/.test(words);

function withScripts(node: Tex, number?: string): string {
  const [base, sub, sup] = [node.base, node.sub, node.sup].map((part, i) => (i === 0 && number ? number : part ? sayAll(list(part)) : ''));
  const under = !sub ? '' : base === 'log' ? `base ${sub}` : base === 'the limit of' ? `as ${sub}, ` : / of$/.test(base) ? `${sup ? 'from' : 'over'} ${sub}` : `sub ${sub}`;
  // The limits of a sum.
  if (/^the (sum|product|integral) of$/.test(base)) return `${base.slice(0, -3)} ${under}${sup ? ` to ${sup}` : ''} of`;
  if (base === 'the limit of') return `the limit, ${under}of`;
  const above = !sup ? '' : (POWERS[sup] ?? (sup === 'minus 1' && /^[A-Za-z]$/.test(base) && base !== 'x' ? 'inverse' : isShort(sup) ? `to the power ${sup}` : `to the power ${sup}, end of power,`));
  return [base, under, above].filter(Boolean).join(' ');
}

function say(node: Tex): string {
  switch (node.type) {
    case 'textord':
    case 'mathord':
    case 'atom':
      return wordFor(node.text!);
    case 'op':
      return node.name ? (WORDS[node.name as string] ?? (node.name as string).replace('\\', '')) : sayAll(list(node.body));
    case 'operatorname':
      return letters(list(node.body));
    case 'text':
      return letters(list(node.body)).trim();
    case 'font':
      return node.font === 'mathrm' ? letters(list(node.body)) : sayAll(list(node.body));
    case 'supsub':
      return withScripts(node);
    case 'genfrac': {
      const [top, bottom] = [node.numer, node.denom].map((part) => sayAll(list(part)));
      if (!node.hasBarLine) return `${top} choose ${bottom}`;
      return isShort(top) && isShort(bottom) ? `${top} over ${bottom}` : `the fraction ${top}, over ${bottom}, end of fraction,`;
    }
    case 'sqrt': {
      const [inside, index] = [node.body, node.index].map((part) => sayAll(list(part)));
      const root = index === '3' ? 'the cube root of' : index ? `root ${index} of` : 'the square root of';
      return isShort(inside) ? `${root} ${inside}` : `${root} ${inside}, end of root,`;
    }
    case 'leftright':
      if (list(node.body).length === 1 && list(node.body)[0].type === 'array') return say(list(node.body)[0]);
      return [node.left, sayAll(list(node.body)), node.right].map((part, i) => (i === 1 ? part : part === '.' ? '' : wordFor(part as string))).filter(Boolean).join(' ');
    case 'delimsizing':
      return wordFor(node.delim as string);
    case 'array':
      return `the matrix with rows ${(node.body as Tex[][]).map((row) => row.map((cell) => sayAll([cell])).join(', ')).join(', and ')}`;
    case 'accent':
      return `${sayAll(list(node.base))} ${ACCENTS[node.label as string] ?? ''}`.trim();
    case 'ordgroup':
    case 'styling':
    case 'sizing':
    case 'color':
    case 'mclass':
    case 'underline':
    case 'overline':
    case 'lap':
    case 'vcenter':
      return sayAll(list(node.body));
    case 'htmlmathml':
      return sayAll(list(node.mathml));
    case 'kern':
    case 'spacing':
    case 'phantom':
    case 'cr':
      return '';
  }
  throw new Error(`lib/speak.ts can't say a ${node.type}`);
}

/** The formula a <math> was made from. */
const sourceOf = (node: MarkupNode): string => (node.tagName === 'annotation' ? (node.children?.[0]?.value ?? '') : (node.children ?? []).map(sourceOf).join(''));

/** Gives every formula in there a name. */
export function nameFormulas(node: MarkupNode): void {
  if (node.tagName === 'math') node.properties = { ...node.properties, ariaLabel: speak(sourceOf(node)) };
  else node.children?.forEach(nameFormulas);
}

/** The options of the questions in a lesson, for astro.config.mjs. */
export const nameOptions = () =>
  function walk(node: MarkupNode): void {
    if (node.name === 'Choice') nameFormulas(node);
    else node.children?.forEach(walk);
  };

/** @throws when there is something in it that this file has no words for. */
export function speak(tex: string): string {
  const tree = (katex as unknown as { __parse(tex: string): Tex[] }).__parse(tex);
  return sayAll(tree).replace(/\s+/g, ' ').replace(/ ,/g, ',').replace(/,$/, '').trim();
}
