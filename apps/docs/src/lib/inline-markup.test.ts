import { describe, expect, it } from 'vitest';
import { renderInline } from './inline-markup';

describe('renderInline', () => {
  it.each([
    ['A transformer is `x @ W_q`.', 'A transformer is <code>x @ W_q</code>.'],
    ['Use **one** of *these*.', 'Use <strong>one</strong> of <em>these</em>.'],
    ['2 * 3 * 4', '2 * 3 * 4'],
    ['It costs $5.', 'It costs $5.'],
    ['a < b & c', 'a &lt; b &amp; c'],
    ['`<script>`', '<code>&lt;script&gt;</code>'],
    ["What's left?", "What's left?"],
  ])('%s', (source, html) => {
    expect(renderInline(source)).toBe(html);
  });

  it('typesets math', () => {
    expect(renderInline('so $x^2$ grows')).toMatch(/^so <span class="katex">.*<\/span> grows$/s);
  });

  it('fails the build on broken math', () => {
    expect(() => renderInline('$\\frac{1$')).toThrow();
  });
});
