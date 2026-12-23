import { describe, expect, it } from 'vitest';
import { renderInline } from './inline-markup';

describe('renderInline', () => {
  it.each([
    ['A transformer is `x @ W_q`.', 'A transformer is <span class="one-piece"><code>x @ W_q</code>.</span>'],
    ['Use **one** of *these*.', 'Use <strong>one</strong> of <em>these</em>.'],
    ['2 * 3 * 4', '2 * 3 * 4'],
    ['It costs $5.', 'It costs $5.'],
    ['It costs $5, and then $10.', 'It costs $5, and then $10.'],
    ['2*3 and 4*5', '2*3 and 4*5'],
    ['*a*b', '*a*b'],
    ['a *b* c', 'a <em>b</em> c'],
    ['(*really*)', '(<em>really</em>)'],
    ['a < b & c', 'a &lt; b &amp; c'],
    ['`<script>`', '<span class="one-piece"><code>&lt;script&gt;</code></span>'],
    ['`a line of code that has to wrap`', '<code>a line of code that has to wrap</code>'],
    ["What's left?", "What's left?"],
    ['GPT-2 & "top-k"', '<span class="unbroken">GPT-2</span> &amp; <span class="unbroken">&quot;top-k</span>&quot;'],
  ])('%s', (source, html) => {
    expect(renderInline(source)).toBe(html);
  });

  it('typesets math', () => {
    expect(renderInline('so $x^2$ grows')).toMatch(/^so <span class="katex">.*<\/span> grows$/s);
  });

  it('holds a formula together with what touches it', () => {
    expect(renderInline('so $x$, then')).toMatch(/^so <span class="one-piece"><span class="katex">.*<\/span>,<\/span> then$/s);
    expect(renderInline('the $y$-axis')).toMatch(/^the <span class="one-piece">.*-axis<\/span>$/s);
    expect(renderInline('(here $x$)')).toMatch(/^\(here <span class="one-piece">.*\)<\/span>$/s);
    expect(renderInline('($x$ < 2)')).toMatch(/^<span class="one-piece">\(<span class="katex">.*<\/span><\/span> &lt; 2\)$/s);
    expect(renderInline('$a$,$b$').match(/one-piece/g)).toHaveLength(1);
  });

  it('fails the build on broken math', () => {
    expect(() => renderInline('$\\frac{1$')).toThrow();
  });
});
