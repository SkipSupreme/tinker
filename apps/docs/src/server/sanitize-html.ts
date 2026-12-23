/**
 * What an admin may put in an email. Workers have no DOM, and DOMPurify needs one.
 *
 * It reads the HTML once, from left to right, and writes everything out again itself:
 * a tag from the list with attributes from the list, or text. Nothing it read is ever
 * passed on as it was, so taking one thing out can't leave a new tag behind.
 */
const TAGS = new Set([
  'a', 'b', 'blockquote', 'br', 'code', 'div', 'em', 'h1', 'h2', 'h3', 'h4', 'hr',
  'i', 'img', 'li', 'ol', 'p', 'pre', 's', 'span', 'strong', 'u', 'ul',
]);
const EMPTY = new Set(['br', 'hr', 'img']);
/** These go with everything in them. */
const DROPPED = new Set(['embed', 'iframe', 'math', 'noscript', 'object', 'script', 'style', 'svg', 'template', 'textarea', 'title', 'xmp']);

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", colon: ':', tab: '\t', newline: '\n' };
const decode = (text: string) =>
  text.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));?/gi, (whole, decimal, hex, name) => {
    if (name) return ENTITIES[name.toLowerCase()] ?? whole;
    const code = decimal ? Number(decimal) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
const encode = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** An email isn't on any site, so only a whole address leads somewhere. */
function address(value: string, protocols: readonly string[]): string | null {
  const url = URL.parse(value.trim());
  return url && protocols.includes(url.protocol) ? url.href : null;
}

type Attributes = Map<string, string>;
function attributesOf(tag: string, given: Attributes): string {
  const kept: Attributes = new Map();
  const copy = (...names: string[]) => names.forEach((n) => given.has(n) && kept.set(n, given.get(n)!));
  if (tag === 'a') {
    const href = address(given.get('href') ?? '', ['http:', 'https:', 'mailto:']);
    if (href) kept.set('href', href);
    copy('title');
    if (given.get('target') === '_blank') kept.set('target', '_blank').set('rel', 'noopener noreferrer');
  }
  if (tag === 'img') {
    const src = address(given.get('src') ?? '', ['http:', 'https:']);
    if (src) kept.set('src', src);
    copy('alt', 'width', 'height');
  }
  return [...kept].map(([name, value]) => ` ${name}="${encode(value)}"`).join('');
}

/** The attributes of a tag, from behind its name to behind its >. Null if it never ends. */
function readAttributes(html: string, from: number): { given: Attributes; end: number } | null {
  const given: Attributes = new Map();
  const next = /[\s/]*(?:(>)|([^\s/>=]+)(?:\s*=\s*(?:"([^"]*)(?:"|$)|'([^']*)(?:'|$)|([^\s>]*)))?|=)/y;
  for (next.lastIndex = from; ; ) {
    const found = next.exec(html);
    if (!found) return null;
    const [, close, name, double, single, bare] = found;
    if (close) return { given, end: next.lastIndex };
    if (name && !given.has(name.toLowerCase())) given.set(name.toLowerCase(), decode(double ?? single ?? bare ?? ''));
  }
}

const asText = (html: string) => html.replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function sanitizeEmailHtml(html: string): string {
  let out = '';
  let at = 0;
  /** Goes on behind the first `what`, or at the end of everything if there isn't one. */
  const skip = (what: RegExp, to: string) => {
    what.lastIndex = at;
    const end = html.indexOf(to, what.exec(html)?.index ?? html.length);
    at = end === -1 ? html.length : end + to.length;
  };
  while (at < html.length) {
    const open = html.indexOf('<', at);
    if (open === -1) return out + asText(html.slice(at));
    out += asText(html.slice(at, open));
    at = open;

    if (html.startsWith('<!--', at)) {
      skip(/-->/g, '-->');
      continue;
    }
    const start = /<(\/?)([a-z][a-z0-9]*)(?=[\s/>])/iy;
    start.lastIndex = at;
    const found = start.exec(html);
    if (!found) {
      out += '&lt;';
      at += 1;
      continue;
    }
    const rest = readAttributes(html, start.lastIndex);
    if (!rest) return out + asText(html.slice(at));
    at = rest.end;
    const tag = found[2].toLowerCase();
    const closes = found[1] === '/';
    if (DROPPED.has(tag)) {
      if (!closes) skip(new RegExp(`</${tag}(?=[\\s/>])`, 'gi'), '>');
    } else if (TAGS.has(tag)) {
      if (!closes) out += `<${tag}${attributesOf(tag, rest.given)}${EMPTY.has(tag) ? ' /' : ''}>`;
      else if (!EMPTY.has(tag)) out += `</${tag}>`;
    }
  }
  return out;
}
