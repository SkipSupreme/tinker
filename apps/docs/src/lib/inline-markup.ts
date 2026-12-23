/**
 * Turns the short strings authors write in props (hints, summaries, notes) into
 * HTML. Knows `code`, $math$, **bold** and *emphasis*, and escapes the rest.
 * Runs at build time only, so KaTeX never ships to the browser for this.
 */
import katex from 'katex';
import { SHORT_CODE, SHORT_ENDING } from './keep-together.ts';
import { speak } from './speak.ts';

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ENTITIES[c]);
/** Text without any marks in it. */
const prose = (s: string) => s.split(SHORT_ENDING).map((piece, i) => (i % 2 ? `<span class="unbroken">${escape(piece)}</span>` : escape(piece))).join('');

const SPANS: { mark: string; html: (inner: string) => string }[] = [
  { mark: '`', html: (s) => `<code>${escape(s)}</code>` },
  { mark: '$', html: (s) => katex.renderToString(s, { throwOnError: true }).replace('<math ', `<math aria-label="${escape(speak(s))}" `) },
  { mark: '**', html: (s) => `<strong>${renderInline(s)}</strong>` },
  { mark: '*', html: (s) => `<em>${renderInline(s)}</em>` },
];

const inWord = (c: string | undefined) => c !== undefined && /\w/.test(c);

/**
 * Where the span that starts with `mark` at `at` closes, or -1 when nothing
 * starts there. "2 * 3", "2*3 and 4*5" and "$5, and then $10" are plain text.
 */
function endOf(source: string, at: number, mark: string): number {
  const from = at + mark.length;
  if (!source.startsWith(mark, at) || source[from] === undefined || source[from] === ' ') return -1;
  const to = source.indexOf(mark, from + 1);
  if (to === -1) return -1;
  const after = source[to + mark.length];
  if (mark === '$' && (source[to - 1] === ' ' || /\d/.test(after ?? ''))) return -1;
  if (mark === '*' && (inWord(source[at - 1]) || inWord(after))) return -1;
  return to;
}

export function renderInline(source: string): string {
  let out = '';
  let plain = '';
  let at = 0;
  while (at < source.length) {
    const span = SPANS.find(({ mark }) => endOf(source, at, mark) !== -1);
    if (!span) {
      plain += source[at++];
      continue;
    }
    const from = at + span.mark.length;
    const to = endOf(source, at, span.mark);
    let html = span.html(source.slice(from, to));
    at = to + span.mark.length;
    const isMath = span.mark === '$';
    const isShortCode = span.mark === '`' && to - from <= SHORT_CODE;
    if (isMath || isShortCode) {
      // Whatever touches it, like a full stop or a bracket, stays on its line.
      // keep-together.ts does the same for the text of a lesson.
      const [head] = /\S*$/.exec(plain)!;
      const [tail] = /^[^\s$*`]*/.exec(source.slice(at))!;
      plain = plain.slice(0, plain.length - head.length);
      at += tail.length;
      if (head || tail || isShortCode) html = `<span class="one-piece">${escape(head)}${html}${escape(tail)}</span>`;
    }
    out += prose(plain) + html;
    plain = '';
  }
  return out + prose(plain);
}
