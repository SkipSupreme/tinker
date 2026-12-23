/**
 * Reads the questions out of lesson files with the MDX parser the site itself
 * uses, checks them, and renders them for the review page.
 */
import rehypeKatex from 'rehype-katex';
import rehypeStringify from 'rehype-stringify';
import remarkMath from 'remark-math';
import remarkMdx from 'remark-mdx';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

import { DEFAULT_TOLERANCE, findMistake, gradeNumber } from '../src/lib/answer.ts';
import { renderInline } from '../src/lib/inline-markup.ts';
import { keepTogether } from '../src/lib/keep-together.ts';

const ID = /^([a-z][a-z0-9-]*)#([A-Za-z0-9-]+)$/;
const JSX = new Set(['mdxJsxFlowElement', 'mdxJsxTextElement']);
const isComponent = (node) => JSX.has(node.type) && /^[A-Z]/.test(node.name ?? '');

const parser = unified().use(remarkParse).use(remarkMdx).use(remarkMath);

const asHtmlElement = (state, node) =>
  node.name
    ? { type: 'element', tagName: node.name, properties: readProps(node), children: state.all(node) }
    : state.all(node);
const nothing = () => undefined;
const renderer = unified()
  .use(remarkRehype, {
    handlers: {
      mdxJsxFlowElement: asHtmlElement,
      mdxJsxTextElement: asHtmlElement,
      mdxFlowExpression: nothing,
      mdxTextExpression: nothing,
    },
  })
  .use(rehypeKatex)
  .use(keepTogether)
  .use(rehypeStringify);

/** The value of an attribute that is written out rather than computed. */
function literal(node) {
  switch (node.type) {
    case 'Literal':
      return node.value;
    case 'UnaryExpression':
      if (node.operator === '-') return -literal(node.argument);
      break;
    case 'TemplateLiteral':
      if (node.expressions.length === 0) return node.quasis[0].value.cooked;
      break;
    case 'ObjectExpression':
      return Object.fromEntries(node.properties.map((p) => [p.key.name ?? String(p.key.value), literal(p.value)]));
  }
  throw new Error('has to be a plain value, not something computed');
}

function readProps(node) {
  const props = {};
  for (const { name, value } of node.attributes) {
    if (value === null || value === undefined) props[name] = true;
    else if (typeof value === 'string') props[name] = value;
    else {
      try {
        props[name] = literal(value.data.estree.body[0].expression);
      } catch (e) {
        throw new Error(`${name} ${e.message}`);
      }
    }
  }
  return props;
}

function* walk(node) {
  yield node;
  for (const child of node.children ?? []) yield* walk(child);
}

/** The same tree without widgets and answer options, which review cannot mount. */
function withoutComponents(node) {
  if (!node.children) return node;
  const children = node.children.filter((c) => !isComponent(c)).map(withoutComponents);
  return { ...node, children: children.filter((c) => !isBlankParagraph(c)) };
}
const isBlankParagraph = (node) =>
  node.type === 'paragraph' && node.children.every((c) => c.type === 'text' && !c.value.trim());

function render(node) {
  // A <Choice> on one line holds words, not paragraphs.
  const children = node.type === 'mdxJsxTextElement' ? [{ type: 'paragraph', children: node.children }] : node.children;
  const root = withoutComponents({ type: 'root', children });
  return renderer.stringify(renderer.runSync(root)).trim();
}

const inline = (text) => (text === undefined ? null : renderInline(text));

/** What is wrong with a question, or nothing. Yields one message per problem. */
function* problems(tag, props, choices) {
  for (const name of ['hint', 'why', 'title', 'prompt']) {
    if (props[name] !== undefined && (typeof props[name] !== 'string' || !props[name].trim())) yield `${name} is empty`;
  }
  if (tag === 'StepChoice') {
    const right = choices.filter((c) => c.props.correct).length;
    if (choices.length < 2) yield 'needs at least two <Choice> options';
    if (right === 0) yield 'has no <Choice correct>';
    if (props.single && right > 1) yield `is single but has ${right} correct options`;
    for (const c of choices) if (c.props.correct && c.props.why) yield "a correct <Choice> has a why. Put it on the <StepChoice>, where it is shown after answering";
    return;
  }
  const { answer, tolerance = DEFAULT_TOLERANCE, mistakes = {} } = props;
  if (!Number.isFinite(answer)) {
    yield 'needs a numeric answer';
    return;
  }
  if (!Number.isFinite(tolerance) || tolerance < 0) yield 'tolerance has to be zero or more';
  const known = Object.keys(mistakes).map(Number);
  for (const key of Object.keys(mistakes)) {
    const found = findMistake(key, answer, tolerance, known);
    if (!Number.isFinite(Number(key))) yield `mistake "${key}" is not a number`;
    else if (gradeNumber(key, answer, tolerance) === 'right') yield `mistake "${key}" would be graded as right`;
    else if (found !== Number(key)) yield `mistake "${key}" gets the reply for ${found ?? 'no mistake at all'}`;
  }
}

/**
 * Every question in the given files, ready for the review page.
 * @param {{ filename: string, content: string }[]} files
 * @returns {{ questions: Record<string, object>, errors: string[] }}
 */
export function readQuestions(files) {
  const questions = {};
  const firstSeen = new Map();
  const errors = [];

  for (const { filename, content } of files) {
    const slug = filename.replace(/\.mdx$/, '');
    // Frontmatter is blanked rather than cut, so line numbers stay true.
    const source = content.replace(/^---\n[\s\S]*?\n---\n/, (block) => block.replace(/[^\n]/g, ''));
    let tree;
    try {
      tree = parser.parse(source);
    } catch (e) {
      errors.push(`${filename}:${e.line ?? 1} - ${e.reason ?? e.message}`);
      continue;
    }

    for (const node of walk(tree)) {
      if (!isComponent(node) || !['StepCheck', 'StepChoice'].includes(node.name)) continue;
      const where = `${filename}:${node.position.start.line}`;
      const fail = (message) => errors.push(`${where} - ${message}`);
      try {
        const props = readProps(node);
        const { id } = props;
        if (typeof id !== 'string') {
          fail(`<${node.name}> has no id`);
          continue;
        }
        const [, idSlug] = ID.exec(id) ?? [];
        if (!idSlug) fail(`id "${id}" should look like "${slug}#short-name"`);
        else if (idSlug !== slug) fail(`id "${id}" belongs in ${idSlug}.mdx`);
        if (firstSeen.has(id)) fail(`id "${id}" is already used at ${firstSeen.get(id)}`);
        firstSeen.set(id, where);

        const inside = [...walk(node)].slice(1).filter(isComponent);
        const choices = inside
          .filter((n) => n.name === 'Choice')
          .map((n) => ({ props: readProps(n), html: render(n) }));
        for (const message of problems(node.name, props, choices)) fail(`${id}: ${message}`);

        const shared = {
          lessonSlug: slug,
          title: props.title ?? null,
          promptHTML: render(node),
          hint: inline(props.hint),
          why: inline(props.why),
          /** The prompt had a widget in it, which review cannot show. */
          widget: inside.some((n) => n.name !== 'Choice'),
        };
        questions[id] =
          node.name === 'StepCheck'
            ? {
                ...shared,
                answerType: 'check',
                answer: props.answer,
                tolerance: props.tolerance ?? DEFAULT_TOLERANCE,
                answerLabel: inline(props.prompt ?? 'Answer'),
                mistakes: Object.entries(props.mistakes ?? {}).map(([value, says]) => ({ value: Number(value), says: inline(says) })),
              }
            : {
                ...shared,
                answerType: 'choice',
                single: props.single === true,
                options: choices.map((c) => ({ html: c.html, correct: c.props.correct === true, why: inline(c.props.why) })),
              };
      } catch (e) {
        fail(e.message);
      }
    }
  }
  return { questions, errors };
}
