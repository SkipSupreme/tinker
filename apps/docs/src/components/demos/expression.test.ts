import { describe, expect, it } from 'vitest';
import { boxWidth, draw, isBranch, parse, show, solve, trouble, valueOf, work, write, type Tree } from './expression';

/** Works out the whole tree from the bottom up, the way someone would press it. */
function answer(source: string): number | string {
  const done = new Map<Tree, number>();
  function press(tree: Tree): string {
    if ('minus' in tree) return press(tree.minus);
    if (!isBranch(tree)) return '';
    const stuck = press(tree.left) || press(tree.right);
    if (stuck) return stuck;
    const [l, r] = [valueOf(tree.left, done)!, valueOf(tree.right, done)!];
    const why = trouble(tree.op, l, r);
    if (!why) done.set(tree, work(tree.op, l, r));
    return why;
  }
  const tree = parse(source);
  return press(tree) || valueOf(tree, done)!;
}

describe('expressions', () => {
  it.each([
    ['1 + 3 * 2^2', 13], ['(1 + 3 * 2)^2', 49], ['-2^2', -4], ['(-2)^2', 4], ['2^3^2', 512], ['2^-1', 0.5], ['12 / 2 * 3', 18], ['10 - 4 - 3', 3],
    ['2²³', 8388608], ['2⁻¹', 0.5], ['3² + 4²', 25], ['6 ÷ 2 × 3', 9], ['0.1 + 0.2 - 0.3', 0], ['1/3*3', 1],
  ])('%s is %d', (source, value) => {
    expect(answer(source)).toBeCloseTo(value as number, 12);
  });

  it.each([
    // Shown in four decimals these would all read 0, and 0 ÷ 0 is not 1.
    ['10^-10/10^-10', 'closer to 0'], ['-1/20000', 'closer to 0'], ['10^10', 'more than'],
    ['0/0', 'no single answer'], ['5/0', 'Nothing times 0 gives 5'], ['0^0', "don't agree"],
  ])('%s has no answer to show', (source, why) => {
    expect(answer(source)).toContain(why);
  });

  it.each([['0.00001', 'closer to 0'], ['99999999999', 'more than'], ['(1 + 2', 'never closes'], ['1 +', 'missing at the end'], ['2(3)', 'no sign before'], ['1.2.3', "isn't a number"]])('says what is wrong with %s', (source, why) => {
    expect(() => parse(source)).toThrow(why);
  });

  it('writes an expression back with the brackets it needs', () => {
    expect(['(1 + 3) * 2^2', '1 - (2 - 3)', '(-2)^2', '-(2 + 3)', '4 / (2 * 3)'].map((e) => write(parse(e)).tex)).toEqual([
      '(1 + 3) \\times 2^{2}', '1 - (2 - 3)', '(-2)^{2}', '-(2 + 3)', '4 \\div (2 \\times 3)',
    ]);
  });

  it('marks a number that was cut off', () => {
    expect([show(0.5), show(1 / 3), show(-2 / 3), show(-0)]).toEqual(['0.5', '0.3333…', '-0.6666…', '0']);
  });

  it('works out all it can and leaves the rest', () => {
    const tree = parse('5 / 0 + 2 * 3');
    if (!isBranch(tree)) throw new Error('The + is on top.');
    const done = solve(tree);
    expect([valueOf(tree, done), valueOf(tree.left, done), valueOf(tree.right, done)]).toEqual([null, null, 6]);
    expect(valueOf(parse('-2^2'), done)).toBeNull();
  });
});

describe('the drawing', () => {
  // The long ones print an answer that is wider than the branches under it.
  it.each([
    '1 + 3 * 2^2', '((1 + 3) * 2)^2', '10 - 4 + 3', '-2^2', '-1/7 - 1', '1 - 1/7', '-1/7 + -1/7', '-(1/3)^2', '9^9 + 9^9', '99999 * 9999 + 1', '5/0 + 1', '7',
  ])('has room for every answer in %s', (source) => {
    const tree = parse(source);
    const { spots, twigs, width, height } = draw(tree);
    const done = solve(tree);
    const boxes = spots.map((s) => {
      const half = boxWidth(valueOf(s.tree, done)) / 2;
      return { left: s.x - half, right: s.x + half, top: s.y - 22, bottom: s.y + 22 };
    });
    for (const [i, a] of boxes.entries()) {
      expect(a.left).toBeGreaterThanOrEqual(0);
      expect(a.right).toBeLessThanOrEqual(width);
      expect(a.bottom).toBeLessThanOrEqual(height);
      for (const b of boxes.slice(i + 1)) expect(a.right < b.left || b.right < a.left || a.bottom < b.top || b.bottom < a.top).toBe(true);
    }
    // Every node but the top one hangs from another.
    expect(twigs).toHaveLength(spots.length - 1);
  });

  it('puts an operation above the middle of its branches', () => {
    const { spots } = draw(parse('1 + 2'));
    const [one, two, plus] = spots;
    expect(plus.x).toBe((one.x + two.x) / 2);
    expect(plus.y).toBeLessThan(one.y);
  });
});
