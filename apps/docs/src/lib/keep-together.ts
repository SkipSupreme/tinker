/** Code up to this long never breaks across two lines, or `x @ W` splits after the x. */
export const SHORT_CODE = 24;

export interface MarkupNode {
  type: string;
  value?: string;
  tagName?: string;
  properties?: { className?: string[]; title?: string };
  children?: MarkupNode[];
}

const text = (value: string): MarkupNode => ({ type: 'text', value });
const has = (node: MarkupNode, name: string) => node.properties?.className?.includes(name) ?? false;

/**
 * A browser may start a new line between a formula and the full stop after it,
 * so a formula is held together with whatever touches it: punctuation, a
 * bracket, the end of "x-axis". Short code is too. inline-markup.ts does the
 * same for hints and summaries. Math that KaTeX can't read stops the build.
 */
export const keepTogether = () => (tree: MarkupNode, file: { fail(reason: string): never }) => {
  const walk = (node: MarkupNode): void => {
    if (has(node, 'katex-error')) file.fail(node.properties?.title ?? 'KaTeX could not read a formula');
    const children = node.children ?? [];
    children.forEach(walk);
    children.forEach((child, i) => {
      const isMath = has(child, 'katex');
      const isShortCode = child.tagName === 'code' && node.tagName !== 'pre' && (child.children?.[0]?.value ?? '').length <= SHORT_CODE;
      if (!isMath && !isShortCode) return;
      const [before, after] = [children[i - 1], children[i + 1]].map((n) => (n?.type === 'text' ? n : text('')));
      const [head] = /\S*$/.exec(before.value!)!;
      const [tail] = /^\S*/.exec(after.value!)!;
      if (isMath && !head && !tail) return;
      before.value = before.value!.slice(0, before.value!.length - head.length);
      after.value = after.value!.slice(tail.length);
      children[i] = { type: 'element', tagName: 'span', properties: { className: ['one-piece'] }, children: [text(head), child, text(tail)] };
    });
  };
  walk(tree);
};
