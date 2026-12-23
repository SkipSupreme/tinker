import { describe, expect, it } from 'vitest';
import { readQuestions } from './questions.mjs';

const lesson = (content: string, filename = 'slopes.mdx') => ({ filename, content });
const errorsIn = (content: string) => readQuestions([lesson(content)]).errors;
const only = (content: string) => Object.values(readQuestions([lesson(content)]).questions)[0] as Record<string, unknown>;

const CHECK = `<StepCheck id="slopes#one" title="Try it" answer={3} hint="Rise over run." why="It goes up 3 for every 1 across." mistakes={{ '1/3': "Upside down." }}>\nWhat is the slope?\n</StepCheck>`;

describe('reading questions', () => {
  it('reads a number question', () => {
    expect(only(CHECK)).toEqual({
      lessonSlug: 'slopes',
      title: 'Try it',
      explained: null,
      promptHTML: '<p>What is the slope?</p>',
      hint: 'Rise over run.',
      why: 'It goes up 3 for every 1 across.',
      widget: false,
      answerType: 'check',
      answer: 3,
      tolerance: 0,
      percent: false,
      calculator: false,
      answerLabel: 'Answer',
      mistakes: [{ value: 1 / 3, says: 'Upside down.' }],
    });
  });

  it('knows the steps of a lesson, their words and their addresses', () => {
    const { steps, questions, errors } = readQuestions([
      lesson('<Step title="What\'s a **slope**, in `np.diff`?">\n**Rise** over run, or $\\frac{a}{b}$. **What is it here?** Try `np.diff(y)`.\n</Step>\n\n<Step title="Steeper">\nx\n</Step>\n\n' + CHECK),
    ]);
    expect(errors).toEqual([]);
    expect(steps.slopes).toEqual([
      { id: 'whats-a-slope-in-npdiff', title: "What's a **slope**, in `np.diff`?", terms: ['Rise'], code: ['np.diff'] },
      { id: 'steeper', title: 'Steeper', terms: [], code: [] },
      { id: 'one', title: 'Try it', terms: [], code: [] },
    ]);
    expect(questions['slopes#one']).toMatchObject({ explained: 'steeper' });
  });

  it('refuses two steps at the same address', () => {
    expect(errorsIn(`<Step title="One">\nx\n</Step>\n\n${CHECK}`)).toEqual(['slopes.mdx:5 - there is already a step at #one']);
  });

  it('gives a box that calculates to answers that have to be rounded, unless the author says no', () => {
    const calculates = (more: string) => only(CHECK.replace('answer={3}', `answer={3} ${more}`)).calculator;
    expect([calculates(''), calculates('tolerance={0.1}'), calculates('tolerance={0.1} calculator={false}'), calculates('calculator')]).toEqual([false, true, false, true]);
  });

  it('reads negative answers, known mistakes and explanations', () => {
    const q = only(`<StepCheck id="slopes#one" answer={-3} tolerance={0} why="It goes *down* 3." mistakes={{ 3: "Which way does it go?", '-0.5': "Upside down." }}>\nx\n</StepCheck>`);
    expect(q).toMatchObject({
      answer: -3,
      tolerance: 0,
      why: 'It goes <em>down</em> 3.',
      mistakes: [{ value: 3, says: 'Which way does it go?' }, { value: -0.5, says: 'Upside down.' }],
    });
  });

  it('reads mistakes the way it reads answers', () => {
    const q = only(`<StepCheck id="slopes#one" answer={0.75} mistakes={{ '4/3': "Upside down.", '√2': "x" }}>\nx\n</StepCheck>`);
    expect(q.mistakes).toEqual([{ value: 4 / 3, says: 'Upside down.' }, { value: Math.SQRT2, says: 'x' }]);
  });

  it('insists on help: a hint, a reason, and something to say about a mistake', () => {
    expect(errorsIn('<StepCheck id="slopes#one" answer={3}>\nx\n</StepCheck>')).toEqual([
      'slopes.mdx:1 - slopes#one: has no hint',
      'slopes.mdx:1 - slopes#one: has no why',
      'slopes.mdx:1 - slopes#one: has no reply to a mistake. Add the likeliest one to mistakes',
    ]);
    expect(errorsIn('<StepChoice id="slopes#one" hint="h" why="w">\nx\n\n<Choice why="y">a</Choice>\n<Choice>b</Choice>\n<Choice correct>c</Choice>\n</StepChoice>')).toEqual([
      'slopes.mdx:1 - slopes#one: has a wrong <Choice> without a why',
    ]);
  });

  it('keeps a table a table', () => {
    const q = only('<StepCheck id="slopes#one" answer={1}>\n| a | b |\n|---|---|\n| 1 | 2 |\n</StepCheck>');
    expect(q.promptHTML).toContain('<td>1</td>');
  });

  it('reads a choice question and keeps the options in order', () => {
    const q = only([
      '<StepChoice id="slopes#pick" single why="Slope is rise over run.">',
      'Which is it?',
      '',
      '<Choice why="That is run over rise.">$\\frac{x}{y}$</Choice>',
      '<Choice correct>`y / x`</Choice>',
      '</StepChoice>',
    ].join('\n'));
    expect(q).toMatchObject({ answerType: 'choice', single: true, promptHTML: '<p>Which is it?</p>' });
    const options = q.options as { html: string; correct: boolean; why: string | null }[];
    expect(options.map((o) => o.correct)).toEqual([false, true]);
    expect(options[0].html).toContain('class="katex"');
    expect(options[0].why).toBe('That is run over rise.');
    expect(options[1].html).toBe('<p><span class="one-piece"><code>y / x</code></span></p>');
  });

  it('keeps code blocks and drops widgets', () => {
    const q = only('<StepCheck id="slopes#one" answer={1}>\nLook:\n\n```python\ny = X @ w\n```\n\n<LinePlot client:visible slope={2} />\n\nWell?\n</StepCheck>');
    expect(q.promptHTML).toBe('<p>Look:</p>\n<pre><code class="language-python">y = X @ w\n</code></pre>\n<p>Well?</p>');
    expect(q.widget).toBe(true);
  });

  it('ignores examples inside code fences', () => {
    const { questions, errors } = readQuestions([lesson('```mdx\n<StepCheck id="wrong#x" answer={1}>\n</StepCheck>\n```\n\n' + CHECK)]);
    expect(Object.keys(questions)).toEqual(['slopes#one']);
    expect(errors).toEqual([]);
  });
});

describe('broken questions', () => {
  it.each([
    ['no id', '<StepCheck answer={1}>\nx\n</StepCheck>', 'has no id'],
    ['an id with no #', '<StepCheck id="slopes" answer={1}>\nx\n</StepCheck>', 'should look like "slopes#short-name"'],
    ['an uppercase slug', '<StepCheck id="Slopes#x" answer={1}>\nx\n</StepCheck>', 'should look like'],
    ["another lesson's id", '<StepCheck id="other#x" answer={1}>\nx\n</StepCheck>', 'belongs in other.mdx'],
    ['a repeated id', `${CHECK}\n\n${CHECK}`, 'already used at slopes.mdx:1'],
    ['no answer', '<StepCheck id="slopes#x">\nx\n</StepCheck>', 'needs a numeric answer'],
    ['an answer in quotes', '<StepCheck id="slopes#x" answer="3">\nx\n</StepCheck>', 'needs a numeric answer'],
    ['a computed answer', '<StepCheck id="slopes#x" answer={1 / 3}>\nx\n</StepCheck>', 'answer has to be a plain value'],
    ['an empty hint', '<StepCheck id="slopes#x" answer={1} hint="">\nx\n</StepCheck>', 'hint is empty'],
    ['a mistake that is right', '<StepCheck id="slopes#x" answer={1} tolerance={0.01} mistakes={{ 1.001: "no" }}>\nx\n</StepCheck>', 'would be graded as right'],
    ['a mistake nobody can type', '<StepCheck id="slopes#x" answer={1} mistakes={{ half: "no" }}>\nx\n</StepCheck>', '"half" is not a number'],
    ['a rounded answer with no tolerance', '<StepCheck id="slopes#x" answer={0.3333}>\nx\n</StepCheck>', 'needs a tolerance'],
    ['a true or false in quotes', '<StepChoice id="slopes#x" single="false">\nx\n\n<Choice correct>a</Choice>\n<Choice>b</Choice>\n</StepChoice>', 'single is either there or not'],
    ['an option marked in quotes', '<StepChoice id="slopes#x">\nx\n\n<Choice correct="false">a</Choice>\n<Choice correct>b</Choice>\n</StepChoice>', 'correct is either there or not'],
    ['a step with no title', '<Step>\nx\n</Step>', '<Step> has no title'],
    ['two steps with one title', '<Step title="Again">\nx\n</Step>\n\n<Step title="Again">\nx\n</Step>', 'already a step called "Again"'],
    ['one option', '<StepChoice id="slopes#x">\nx\n\n<Choice correct>a</Choice>\n</StepChoice>', 'at least two'],
    ['no right option', '<StepChoice id="slopes#x">\nx\n\n<Choice>a</Choice>\n<Choice>b</Choice>\n</StepChoice>', 'has no <Choice correct>'],
    ['single with two right', '<StepChoice id="slopes#x" single>\nx\n\n<Choice correct>a</Choice>\n<Choice correct>b</Choice>\n</StepChoice>', 'is single but has 2'],
  ])('reports %s', (_name, content, message) => {
    expect(errorsIn(content).join('\n')).toContain(message);
  });

  it('points at the right line, counting the frontmatter', () => {
    expect(errorsIn('---\ntitle: x\n---\n\n<StepCheck answer={1}>\nx\n</StepCheck>')).toEqual(['slopes.mdx:5 - <StepCheck> has no id']);
  });

  it('reports a file that does not parse and carries on with the others', () => {
    const { questions, errors } = readQuestions([lesson('<StepCheck id="bad#x" answer={1}>', 'bad.mdx'), lesson(CHECK)]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^bad\.mdx:1 - /);
    expect(Object.keys(questions)).toEqual(['slopes#one']);
  });
});
