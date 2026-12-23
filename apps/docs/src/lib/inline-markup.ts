/**
 * Turns the short strings authors write in props (hints, summaries, notes) into
 * HTML. Knows `code`, $math$, **bold** and *emphasis*, and escapes the rest.
 * Runs at build time only, so KaTeX never ships to the browser for this.
 */
import katex from 'katex';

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
    out += escape(plain) + span.html(source.slice(from, to));
    plain = '';
    at = to + span.mark.length;
  }
  return out + escape(plain);
}
