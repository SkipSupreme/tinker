import { expect, it } from 'vitest';
import { sanitizeEmailHtml } from './sanitize-html';

it.each([
  ['<p>Hi <b>there</b>,<br>all</p>', '<p>Hi <b>there</b>,<br />all</p>'],
  ['<P CLASS="x" style="color:red">Hi</P>', '<p>Hi</p>'],
  ['<a href="https://learntinker.com/?a=1&amp;b=2" onclick="x()">go</a>', '<a href="https://learntinker.com/?a=1&amp;b=2">go</a>'],
  ["<a href='https://learntinker.com' target=_blank>go</a>", '<a href="https://learntinker.com/" target="_blank" rel="noopener noreferrer">go</a>'],
  ['<a title="a > b" href="mailto:hi@example.com">mail</a>', '<a href="mailto:hi@example.com" title="a &gt; b">mail</a>'],
  ['<img src="https://learntinker.com/otter.png" alt="It&#39;s an otter" width="200" onerror="x()"/>', '<img src="https://learntinker.com/otter.png" alt="It\'s an otter" width="200" />'],
  ['<section><p>Kept</p></section>', '<p>Kept</p>'],
  ['3 &lt; 4 and 4 &gt; 3, &amp;c.', '3 &lt; 4 and 4 &gt; 3, &amp;c.'],
  ['3 < 4 and 4 > 3', '3 &lt; 4 and 4 &gt; 3'],
  ['a<!-- <b>not</b> this -->b', 'ab'],
])('keeps what is fine in %j', (html, clean) => {
  expect(sanitizeEmailHtml(html)).toBe(clean);
});

it.each([
  ['<script>alert(1)</script>after', 'after'],
  ['<SCRIPT src=//evil.example>alert(1)</script >after', 'after'],
  ['before<script>alert(1)', 'before'],
  ['<svg><a href="https://x.example">x</a></svg>after', 'after'],
  // Taking the inner tag out must not make a new one of what is around it.
  ['<<x>script>alert(1)<<x>/script>', '&lt;script&gt;alert(1)&lt;/script&gt;'],
  ['<<x>img src=x onerror=alert(1)>', '&lt;img src=x onerror=alert(1)&gt;'],
  ['<scr<script></script>ipt>alert(1)</script>', '&lt;script&gt;alert(1)'],
  ['<a href="javascript:alert(1)">x</a>', '<a>x</a>'],
  ['<a href=" java\nscript:alert(1)">x</a>', '<a>x</a>'],
  ['<a href="&#106;avascript&colon;alert(1)">x</a>', '<a>x</a>'],
  ['<a href="data:text/html,x">x</a>', '<a>x</a>'],
  ['<img src="x" onerror="alert(1)">', '<img />'],
  ['<img src="https://x.example/&quot; onerror=&quot;x">', '<img src="https://x.example/%22%20onerror=%22x" />'],
  ['<p title="><script>alert(1)</script>">x</p>', '<p>x</p>'],
  ['<script>alert(1)</scripty>alert(2)</script x>after', 'after'],
  // It never ends, so it's text, and so is everything behind it.
  ['<p', '&lt;p'],
  ['<b x="<i>', '&lt;b x="&lt;i&gt;'],
  ['', ''],
])('leaves nothing dangerous in %j', (html, clean) => {
  expect(sanitizeEmailHtml(html)).toBe(clean);
});

it('is quick about it', () => {
  const before = performance.now();
  sanitizeEmailHtml('<a '.repeat(20_000));
  sanitizeEmailHtml('<!--'.repeat(20_000));
  sanitizeEmailHtml('<script>'.repeat(20_000));
  sanitizeEmailHtml(`<script>${'</script '.repeat(20_000)}`);
  expect(performance.now() - before).toBeLessThan(2_000);
});
