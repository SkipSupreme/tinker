/** Code up to this long never breaks across two lines, or `x @ W` splits after the x. */
export const SHORT_CODE = 24;

/** A word like GPT-2 or top-k. A browser breaks it after the hyphen, and the next line starts with a lonely letter. */
export const SHORT_ENDING = /([^\s-]{1,12}-[\p{L}\d]{1,2}(?![\p{L}\d-]))/u;

export interface MarkupNode {
  type: string;
  value?: string;
  tagName?: string;
  /** Of a component. */
  name?: string | null;
  properties?: { className?: string[]; title?: string; ariaLabel?: string };
  children?: MarkupNode[];
}

const text = (value: string): MarkupNode => ({ type: 'text', value });
const has = (node: MarkupNode, name: string) => node.properties?.className?.includes(name) ?? false;
const span = (className: string, children: MarkupNode[]): MarkupNode => ({ type: 'element', tagName: 'span', properties: { className: [className] }, children });
/** Every other piece of the split is one of those words. */
const holdWords = (value: string): MarkupNode[] => value.split(SHORT_ENDING).map((piece, i) => (i % 2 ? span('unbroken', [text(piece)]) : text(piece)));

/**
 * A browser may start a new line between a formula and the full stop after it,
 * so a formula is held together with whatever touches it: punctuation, a
 * bracket, the end of "x-axis". Short code is too, and so are words like GPT-2.
 * inline-markup.ts does the same for hints and summaries. Math that KaTeX can't
 * read stops the build.
 */
export const keepTogether = () => (tree: MarkupNode, file: { fail(reason: string): never }) => {
  const walk = (node: MarkupNode, isAround: boolean): void => {
    if (has(node, 'katex-error')) file.fail(node.properties?.title ?? 'KaTeX could not read a formula');
    const isProse = isAround && node.tagName !== 'code' && node.tagName !== 'pre' && !has(node, 'katex');
    const children = node.children ?? [];
    children.forEach((child) => walk(child, isProse));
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
      children[i] = span('one-piece', [text(head), child, text(tail)]);
    });
    if (isProse) node.children = children.flatMap((child) => (child.type === 'text' ? holdWords(child.value!) : child));
  };
  walk(tree, true);
};
