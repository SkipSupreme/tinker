import { describe, expect, it } from 'vitest';
import { renderInline } from './inline-markup';
import { nameOptions, speak } from './speak';

describe('speak', () => {
  it.each([
    ['x', 'x'],
    ['-5', 'minus 5'],
    ['0.001', '0.001'],
    ['1{,}024 \\times 2', '1,024 times 2'],
    ['2 \\cdot (-6)', '2 times open parenthesis minus 6 close parenthesis'],
    ['\\mathbf{a} \\cdot \\mathbf{b}', 'a dot b'],
    ['3(x + 1)^2', '3 open parenthesis x plus 1 close parenthesis squared'],
    ['27^{2/3} =', '27 to the power 2 over 3, end of power, equals'],
    ['\\frac{18}{24}', '18 over 24'],
    ['\\frac{\\partial L}{\\partial w_1}', 'partial L over partial w sub 1'],
    ['\\frac{x}{x + 1}', 'the fraction x, over x plus 1, end of fraction'],
    ['\\sqrt{x + 2} + 1', 'the square root of x plus 2, end of root, plus 1'],
    ['\\lvert -7 \\rvert', 'the absolute value of minus 7'],
    ['|\\mathbf{v}|', 'the length of v'],
    ['P(\\text{sick} \\mid +)', 'P of sick given plus'],
    ['P(X = 1)', 'P of open parenthesis X equals 1 close parenthesis'],
    ["f''(-1) =", 'f double prime of minus 1 equals'],
    ['f^{-1}(11)', 'f inverse of 11'],
    ['f(g(4))', 'f of g of 4'],
    ['a(b + c)', 'a open parenthesis b plus c close parenthesis'],
    ['\\log_2 32', 'log base 2 of 32'],
    ['\\sin 75^\\circ', 'sine of 75 degrees'],
    ['\\displaystyle\\lim_{x \\to 3} \\frac{1}{x}', 'the limit, as x goes to 3, of 1 over x'],
    ['\\sum_{i=1}^{n} x_i', 'the sum from i equals 1 to n of x sub i'],
    ['\\begin{bmatrix} 0 & 3 \\\\ 2 & 0 \\end{bmatrix}', 'the matrix with rows 0, 3, and 2, 0'],
    ['W_Q^\\top', 'W sub Q transpose'],
    ['\\Sigma', 'capital sigma'],
  ])('%s', (tex, words) => expect(speak(tex)).toBe(words));

  it('stops at something it has no words for', () => expect(() => speak('\\heartsuit')).toThrow('no word for \\heartsuit'));
});

it('names the formulas in short strings', () => expect(renderInline('Take $x^2$.')).toContain('<math aria-label="x squared" '));

it('names the formulas in options and leaves the ones in the text alone', () => {
  const formula = () => ({ type: 'element', tagName: 'math', children: [{ type: 'element', tagName: 'annotation', children: [{ type: 'text', value: 'y = 2x' }] }] });
  const [asked, option] = [formula(), formula()] as { properties?: { ariaLabel?: string } }[];
  nameOptions()({ type: 'root', children: [asked as never, { type: 'mdxJsxFlowElement', name: 'Choice', children: [option as never] }] });
  expect([asked.properties, option.properties?.ariaLabel]).toEqual([undefined, 'y equals 2 x']);
});
