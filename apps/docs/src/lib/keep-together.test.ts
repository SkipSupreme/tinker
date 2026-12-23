import { describe, expect, it, vi } from 'vitest';
import { keepTogether, type MarkupNode } from './keep-together';

const text = (value: string) => ({ type: 'text', value });
const code = (value: string) => ({ type: 'element', tagName: 'code', children: [text(value)] });
const math = (className = 'katex') => ({ type: 'element', tagName: 'span', properties: { className: [className], title: 'bad formula' }, children: [] });

/** Text as is, code as `x`, a formula as $, and whatever is held together in brackets. */
const show = (n: MarkupNode): string => {
  if (n.type === 'text') return n.value!;
  if (n.properties?.className?.includes('katex')) return '$';
  const inside = n.children!.map(show).join('');
  if (n.tagName === 'code') return `\`${inside}\``;
  if (n.properties?.className?.includes('unbroken')) return `<${inside}>`;
  return n.properties?.className?.includes('one-piece') ? `[${inside}]` : inside;
};
const run = (tagName: string, children: MarkupNode[], file = { fail: vi.fn() as never }) => {
  const tree = { type: 'root', children: [{ type: 'element', tagName, children }] };
  keepTogether()(tree, file);
  return show(tree);
};

describe('keepTogether', () => {
  it.each([
    ['a full stop', [text('so '), math(), text('. Then')], 'so [$.] Then'],
    ['brackets', [text('here ('), math(), text(') and')], 'here [($)] and'],
    ['the end of a word', [text('the '), math(), text('-axis')], 'the [$-axis]'],
    ['nothing', [text('so '), math(), text(' grows')], 'so $ grows'],
    ['two formulas with a comma between', [math(), text(','), math()], '[$,]$'],
    ['short code', [text('use '), code('x @ W'), text('.')], 'use [`x @ W`.]'],
  ])('holds a formula and %s on one line', (_, children, out) => {
    expect(run('p', children)).toBe(out);
  });

  it.each([
    ["GPT-2's list", "<GPT-2>'s list"],
    ['a top-k of 5, or top-p', 'a <top-k> of 5, or <top-p>'],
    ['pre-LN and post-LN', '<pre-LN> and <post-LN>'],
    ['state-of-the-art, well-known and -1', 'state-of-the-art, well-known and -1'],
  ])('keeps a letter or two after a hyphen from ending up alone: %s', (words, out) => {
    expect(run('p', [text(words)])).toBe(out);
    // Highlighted code has more elements inside.
    expect(run('pre', [{ type: 'element', tagName: 'span', children: [text(words)] } as never])).toBe(words);
  });

  it('lets long code wrap, and leaves code blocks alone', () => {
    expect(run('p', [code('a line of code that has to wrap'), text('.')])).toBe('`a line of code that has to wrap`.');
    expect(run('pre', [code('x = 1')])).toBe('`x = 1`');
  });

  it('stops the build on math it cannot read', () => {
    const fail = vi.fn();
    run('p', [math('katex-error')], { fail: fail as never });
    expect(fail).toHaveBeenCalledWith('bad formula');
  });
});
