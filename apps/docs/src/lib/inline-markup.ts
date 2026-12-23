/**
 * Turns the short strings authors write in props (hints, summaries, notes) into
 * HTML. Knows `code`, $math$, **bold** and *emphasis*, and escapes the rest.
 * Runs at build time only, so KaTeX never ships to the browser for this.
 */
import katex from 'katex';
import { SHORT_CODE } from './keep-together.ts';

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ENTITIES[c]);

const SPANS: { mark: string; html: (inner: string) => string }[] = [
  { mark: '`', html: (s) => `<code>${escape(s)}</code>` },
  { mark: '$', html: (s) => katex.renderToString(s, { throwOnError: true }) },
  { mark: '**', html: (s) => `<strong>${renderInline(s)}</strong>` },
  { mark: '*', html: (s) => `<em>${renderInline(s)}</em>` },
];

export function renderInline(source: string): string {
  let out = '';
  let plain = '';
  let at = 0;
  while (at < source.length) {
    const span = SPANS.find(({ mark }) => {
      if (!source.startsWith(mark, at)) return false;
      const next = source[at + mark.length];
      // A mark opens a span only when text follows it directly and it closes
      // again. That leaves "2 * 3" and "$5" alone.
      return next !== undefined && next !== ' ' && source.indexOf(mark, at + mark.length + 1) !== -1;
    });
    if (!span) {
      plain += source[at++];
      continue;
    }
    const from = at + span.mark.length;
    const to = source.indexOf(span.mark, from + 1);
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
    out += escape(plain) + html;
    plain = '';
  }
  return out + escape(plain);
}
