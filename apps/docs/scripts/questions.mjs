/**
 * Reads the steps and the questions out of lesson files with the MDX parser the
 * site itself uses, checks them, and renders the questions for the review page.
 */
import rehypeKatex from 'rehype-katex';
import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkMdx from 'remark-mdx';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

import { findMistake, gradeNumber, readNumber } from '../src/lib/answer.ts';
import { renderInline } from '../src/lib/inline-markup.ts';
import { keepTogether } from '../src/lib/keep-together.ts';
import { anchorOf } from '../src/lib/lesson/anchor.ts';
import { nameFormulas } from '../src/lib/speak.ts';

const ID = /^([a-z][a-z0-9-]*)#([A-Za-z0-9-]+)$/;
const JSX = new Set(['mdxJsxFlowElement', 'mdxJsxTextElement']);
const isComponent = (node) => JSX.has(node.type) && /^[A-Z]/.test(node.name ?? '');

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMdx).use(remarkMath);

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
    case 'ArrayExpression':
      return node.elements.map(literal);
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
  const tree = renderer.runSync(withoutComponents({ type: 'root', children }));
  if (node.name === 'Choice') nameFormulas(tree);
  return renderer.stringify(tree).trim();
}

// Frontmatter is blanked rather than cut, so line numbers stay true.
const parse = (content) => parser.parse(content.replace(/^---\n[\s\S]*?\n---\n/, (block) => block.replace(/[^\n]/g, '')));

/** The widgets a lesson puts on the page, in order, with what it passes to each. */
export const widgetsIn = (content) =>
  [...walk(parse(content))]
    .filter((node) => isComponent(node) && node.attributes.some((a) => a.name.startsWith('client:')))
    .map((node) => ({ name: node.name, props: Object.fromEntries(Object.entries(readProps(node)).filter(([key]) => !key.startsWith('client:'))) }));

const inline = (text) => (text === undefined ? null : renderInline(text));

const targetOf = ({ answer, tolerance = 0, percent = false, calculator = tolerance > 0 }) => ({ answer, tolerance, percent, calculator });

/** Nodes with words that run on, and everything else is a block of its own. */
const RUNS_ON = new Set(['paragraph', 'heading', 'tableCell', 'strong', 'emphasis', 'link']);
/** What a piece of a lesson says, without formulas and widgets. */
const textOf = (node) => (node.type === 'text' || node.type === 'inlineCode' ? node.value : (node.children ?? []).map(textOf).join(RUNS_ON.has(node.type) ? '' : ' '));
/** The words a step introduces, which lessons print in bold. A whole sentence in bold is something else. */
const termsIn = (nodes) =>
  nodes
    .filter((n) => n.type === 'strong' && !n.children.some((c) => c.type === 'inlineMath'))
    .map((n) => textOf(n).replace(/\s+/g, ' ').trim().replace(/[.,:]$/, ''))
    .filter((term) => term.length <= 40 && !term.endsWith('?'));
/** The names in its code, such as nn.Linear and zero_grad. */
const codeIn = (nodes) => [...new Set(nodes.filter((n) => n.type === 'inlineCode' || n.type === 'code').flatMap((n) => n.value.match(/[a-z_][\w.]*\w\w/gi) ?? []))];

/** What is wrong with a question, or nothing. Yields one message per problem. */
function* problems(tag, props, choices) {
  for (const name of ['hint', 'why', 'title', 'prompt']) {
    if (props[name] !== undefined && (typeof props[name] !== 'string' || !props[name].trim())) yield `${name} is empty`;
  }
  for (const [name, value] of [props, ...choices.map((c) => c.props)].flatMap(Object.entries)) {
    // single="false" is a string, and the page would take it for yes.
    if (['single', 'correct', 'percent', 'calculator'].includes(name) && typeof value !== 'boolean') yield `${name} is either there or not, so write it without a value`;
  }
  // The three kinds of help that DESIGN.md asks for.
  if (props.hint === undefined) yield 'has no hint';
  if (props.why === undefined) yield 'has no why';
  if (tag === 'StepChoice') {
    const right = choices.filter((c) => c.props.correct).length;
    if (choices.length < 2) yield 'needs at least two <Choice> options';
    if (right === 0) yield 'has no <Choice correct>';
    if (props.single && right > 1) yield `is single but has ${right} correct options`;
    if (choices.some((c) => !c.props.correct && !c.props.why)) yield 'has a wrong <Choice> without a why';
    for (const c of choices) if (c.props.correct && c.props.why) yield "a correct <Choice> has a why. Put it on the <StepChoice>, where it is shown after answering";
    return;
  }
  const { answer, mistakes = {} } = props;
  const target = targetOf(props);
  if (Object.keys(mistakes).length === 0) yield 'has no reply to a mistake. Add the likeliest one to mistakes';
  if (!Number.isFinite(answer)) {
    yield 'needs a numeric answer';
    return;
  }
  if (!Number.isFinite(target.tolerance) || target.tolerance < 0) yield 'tolerance has to be zero or more';
  if (props.tolerance === undefined && /\.\d{3}/.test(String(answer))) yield 'needs a tolerance, because someone will type more or fewer decimals, or a fraction. Write 0 if the answer is exact';
  const known = Object.keys(mistakes).map((key) => readNumber(key)?.value);
  for (const key of Object.keys(mistakes)) {
    const value = readNumber(key)?.value;
    if (value === undefined) yield `mistake "${key}" is not a number`;
    else if (gradeNumber(key, target) === 'right') yield `mistake "${key}" would be graded as right`;
    else if (known.includes(undefined)) continue;
    else if (findMistake(key, target, known) !== value) yield `mistake "${key}" gets the reply for ${findMistake(key, target, known) ?? 'no mistake at all'}`;
  }
}

/**
 * Every question in the given files, ready for the review page, and the steps of
 * every lesson with the words that the search looks for.
 * @param {{ filename: string, content: string }[]} files
 * @returns {{ questions: Record<string, object>, steps: Record<string, object[]>, errors: string[] }}
 */
export function readQuestions(files) {
  const questions = {};
  const steps = {};
  const firstSeen = new Map();
  const errors = [];

  for (const { filename, content } of files) {
    const slug = filename.replace(/\.mdx$/, '');
    let tree;
    try {
      tree = parse(content);
    } catch (e) {
      errors.push(`${filename}:${e.line ?? 1} - ${e.reason ?? e.message}`);
      continue;
    }

    const titles = new Set();
    const anchors = new Set();
    /** The last step that wasn't a question. */
    let explained = null;
    steps[slug] = [];
    for (const node of walk(tree)) {
      if (!isComponent(node) || !['Step', 'StepCheck', 'StepChoice'].includes(node.name)) continue;
      const where = `${filename}:${node.position.start.line}`;
      const fail = (message) => errors.push(`${where} - ${message}`);
      try {
        const props = readProps(node);
        // What a learner has done is kept under the title of the step.
        if (titles.has(props.title)) fail(`there is already a step called "${props.title}"`);
        else if (props.title) titles.add(props.title);
        const anchor = anchorOf(props);
        const said = [...walk(node)];
        steps[slug].push({ id: anchor, title: props.title, terms: termsIn(said), code: codeIn(said) });
        if (node.name === 'Step') {
          if (!props.title) fail('<Step> has no title');
          else if (anchors.has(anchor)) fail(`there is already a step at #${anchor}`);
          anchors.add(anchor);
          explained = anchor;
          continue;
        }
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

        if (anchors.has(anchor)) fail(`there is already a step at #${anchor}`);
        anchors.add(anchor);
        const inside = said.slice(1).filter(isComponent);
        const choices = inside
          .filter((n) => n.name === 'Choice')
          .map((n) => ({ props: readProps(n), html: render(n) }));
        for (const message of problems(node.name, props, choices)) fail(`${id}: ${message}`);

        const shared = {
          lessonSlug: slug,
          title: props.title ?? null,
          /** Where to read it again. */
          explained,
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
                ...targetOf(props),
                answerLabel: inline(props.prompt ?? 'Answer'),
                mistakes: Object.entries(props.mistakes ?? {}).map(([value, says]) => ({ value: readNumber(value)?.value, says: inline(says) })),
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
  return { questions, steps, errors };
}
