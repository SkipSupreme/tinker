<script lang="ts">
  /**
   * Draws how an expression groups. The learner works it out one operation at
   * a time, in any order the tree allows.
   *   <ExpressionTreeBuilder />                        one expression, bracketed five ways
   *   <ExpressionTreeBuilder expression="-2^2" />      any other expression
   */
  import { Tex } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';

  interface Props {
    expression?: string;
  }
  let { expression }: Props = $props();

  type Op = '+' | '-' | '*' | '/' | '^';
  type Leaf = { value: number };
  type Branch = { op: Op; left: Tree; right: Tree };
  /** The minus in −2². It turns its branch over as soon as that is a number. */
  type Minus = { minus: Tree };
  type Tree = Leaf | Branch | Minus;

  const isBranch = (tree: Tree): tree is Branch => 'op' in tree;

  // The same numbers and signs in the same order, bracketed every way there is.
  const GROUPINGS = ['1 + 3 * 2^2', '(1 + 3) * 2^2', '1 + (3 * 2)^2', '(1 + 3 * 2)^2', '((1 + 3) * 2)^2'];
  const SAY: Record<Op, string> = { '+': 'plus', '-': 'minus', '*': 'times', '/': 'divided by', '^': 'to the power of' };
  const SIGN: Record<Op, string> = { '+': '+', '-': '-', '*': '\\times', '/': '\\div', '^': '\\text{\\textasciicircum}' };
  const MOST = 1e9;

  /** Reads an expression, or throws a sentence about what is wrong with it. */
  function parse(source: string): Tree {
    const text = source
      .replaceAll('**', '^')
      .replace(/[×·]/g, '*')
      .replaceAll('÷', '/')
      .replaceAll('−', '-')
      .replaceAll('²', '^2')
      .replaceAll('³', '^3');
    let at = 0;
    const next = () => {
      while (text[at] === ' ') at++;
      return text[at] ?? '';
    };
    const take = <T extends string>(...signs: T[]) => (signs.includes(next() as T) ? (text[at++] as T) : null);

    function sum(): Tree {
      let left = product();
      for (let op; (op = take('+', '-')); ) left = { op, left, right: product() };
      return left;
    }
    function product(): Tree {
      let left = signed();
      for (let op; (op = take('*', '/')); ) left = { op, left, right: signed() };
      return left;
    }
    // Weaker than a power, so −2² is −(2²).
    function signed(): Tree {
      if (!take('-')) return power();
      const minus = signed();
      return 'value' in minus ? { value: -minus.value } : { minus };
    }
    function power(): Tree {
      const left = atom();
      return take('^') ? { op: '^', left, right: signed() } : left;
    }
    function atom(): Tree {
      if (take('(')) {
        const inside = sum();
        if (!take(')')) throw new Error('One of the brackets never closes.');
        return inside;
      }
      const here = next();
      const from = at;
      while (/[\d.]/.test(text[at] ?? '')) at++;
      const digits = text.slice(from, at);
      if (digits) {
        const value = Number(digits);
        if (Number.isNaN(value)) throw new Error(`${digits} isn't a number I know.`);
        return { value };
      }
      if (!here) throw new Error('Something is missing at the end.');
      if (here === ')') throw new Error('Something is missing before the closing bracket.');
      if ('+-*/^'.includes(here)) throw new Error(`Something is missing before the ${here} sign.`);
      throw new Error(`I don't know what to do with ${here}.`);
    }

    const tree = sum();
    const left = next();
    if (left === ')') throw new Error('There is a closing bracket with nothing to close.');
    if (/[\d(]/.test(left)) throw new Error(`There is no sign before the ${left}. If you mean times, type *.`);
    if (left) throw new Error(`I don't know what to do with ${left}.`);
    return tree;
  }

  function work(op: Op, l: number, r: number): number {
    if (op === '+') return l + r;
    if (op === '-') return l - r;
    if (op === '*') return l * r;
    if (op === '/') return l / r;
    return l ** r;
  }

  /** Why an operation can't be done, or nothing if it can. */
  function trouble(op: Op, l: number, r: number): string {
    if (op === '/' && r === 0)
      return l === 0 ? 'Any number times 0 gives 0, so this has no single answer.' : `Nothing times 0 gives ${spoken(l)}, so this has no answer.`;
    if (op === '^' && l === 0 && r === 0) return "People don't agree about 0 to the power of 0, so I'll leave that one alone.";
    if (op === '^' && l === 0 && r < 0) return 'That would mean dividing by 0, so it has no answer.';
    const value = work(op, l, r);
    if (Number.isNaN(value)) return "I can't work out a power like that.";
    return Math.abs(value) > MOST ? 'That comes to more than this picture can hold.' : '';
  }

  /** Four decimal places, with … when there are more. */
  function show(value: number): string {
    const near = Math.round(value * 1e4) / 1e4 + 0;
    return Math.abs(near - value) < 1e-9 ? String(near) : `${(Math.trunc(value * 1e4) / 1e4).toFixed(4)}\\ldots`;
  }
  const spoken = (value: number) => show(value).replace('\\ldots', '…');

  /** The expression as it stands, with finished branches written as numbers. */
  function write(tree: Tree): { tex: string; strength: number; minusFirst: boolean } {
    const value = valueOf(tree);
    if (value !== null) return { tex: show(value), strength: value < 0 ? 3 : 9, minusFirst: value < 0 };
    const bracket = (part: { tex: string }) => `(${part.tex})`;
    if (!isBranch(tree)) {
      const inside = write((tree as Minus).minus);
      return { tex: `-${inside.strength < 4 ? bracket(inside) : inside.tex}`, strength: 3, minusFirst: true };
    }
    const left = write(tree.left);
    const right = write(tree.right);
    if (tree.op === '^') return { tex: `${left.strength < 9 ? bracket(left) : left.tex}^{${right.tex}}`, strength: 4, minusFirst: false };
    const strength = tree.op === '+' || tree.op === '-' ? 1 : 2;
    const first = left.strength < strength ? bracket(left) : left.tex;
    const second = right.strength <= strength || right.minusFirst ? bracket(right) : right.tex;
    return { tex: `${first} ${SIGN[tree.op]} ${second}`, strength, minusFirst: left.minusFirst && first === left.tex };
  }

  let source = $state(expression ?? GROUPINGS[0]);
  let done: Map<Tree, number> = $state.raw(new Map());
  let lines: string[] = $state([]);
  let note = $state('');
  /** What each expression came to, once they have worked it out. */
  let answers: Record<string, string> = $state({});
  let stage: HTMLDivElement;

  const parsed = $derived.by(() => {
    try {
      return { tree: parse(source), problem: '' };
    } catch (e) {
      return { tree: null, problem: source.trim() ? (e as Error).message : 'Type an expression to see its tree.' };
    }
  });
  function valueOf(tree: Tree): number | null {
    if ('value' in tree) return tree.value + 0;
    if (isBranch(tree)) return done.get(tree) ?? null;
    const inside = valueOf(tree.minus);
    return inside === null ? null : -inside + 0;
  }
  const isReady = (tree: Branch) => valueOf(tree) === null && valueOf(tree.left) !== null && valueOf(tree.right) !== null;

  function load(next: string) {
    source = next;
    done = new Map();
    lines = [];
    note = '';
  }

  function press(tree: Branch) {
    if (valueOf(tree) !== null) return;
    if (!isReady(tree)) {
      note = 'Not yet. That one is waiting for a branch below it.';
      return;
    }
    const l = valueOf(tree.left)!;
    const r = valueOf(tree.right)!;
    note = trouble(tree.op, l, r);
    if (note) return;
    done = new Map(done).set(tree, work(tree.op, l, r));
    lines.push(write(parsed.tree!).tex);
    const answer = valueOf(parsed.tree!);
    if (answer === null) return;
    note = expression ? 'Done.' : 'Done. Now try another grouping.';
    if (!(source in answers)) celebrateCorrect(stage);
    answers[source] = show(answer);
  }

  // Leaves sit side by side, and each operation sits above the middle of its branches.
  const SIZE = 44;
  const GAP = 6;
  const DOWN = 62;
  type Spot = { tree: Tree; x: number; y: number };
  const drawing = $derived.by(() => {
    const spots: Spot[] = [];
    const twigs: { from: Spot; to: Spot }[] = [];
    let across = 0;
    let deepest = 0;
    function leaf(tree: Tree) {
      const wide = Math.max(SIZE, 10 * spoken(valueOf(tree) ?? 0).length + 16);
      across += wide + GAP;
      return across - GAP - wide / 2;
    }
    function place(tree: Tree, depth: number): Spot {
      deepest = Math.max(deepest, depth);
      const branches = isBranch(tree) ? [tree.left, tree.right] : 'minus' in tree ? [tree.minus] : [];
      const below = branches.map((t) => place(t, depth + 1));
      const x = below.length ? below.reduce((total, s) => total + s.x, 0) / below.length : leaf(tree);
      const spot = { tree, x, y: SIZE / 2 + DOWN * depth };
      spots.push(spot);
      for (const to of below) twigs.push({ from: spot, to });
      return spot;
    }
    if (parsed.tree) place(parsed.tree, 0);
    return { spots, twigs, width: across - GAP, height: SIZE + DOWN * deepest };
  });
  const operations = $derived(drawing.spots.filter((s) => isBranch(s.tree)).length);
  const name = (tree: Tree) => (valueOf(tree) === null ? 'a branch' : spoken(valueOf(tree)!));
</script>

<div class="widget">
  <p role="status">{note || 'Press an orange operation to work it out.'}</p>

  <div class="stage" bind:this={stage}>
    {#if parsed.tree}
      <div class="scroll">
        <div class="tree" style:width="{drawing.width}px" style:height="{drawing.height}px">
          <svg width={drawing.width} height={drawing.height} aria-hidden="true">
            {#each drawing.twigs as { from, to } (to)}
              <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
            {/each}
          </svg>
          {#each drawing.spots as { tree, x, y } (tree)}
            {@const value = valueOf(tree)}
            {#if isBranch(tree)}
              <button
                type="button"
                class="node op"
                class:ready={isReady(tree)}
                class:worked={value !== null}
                style:left="{x}px"
                style:top="{y}px"
                aria-disabled={value !== null}
                aria-label={value !== null ? `Comes to ${name(tree)}` : `${name(tree.left)} ${SAY[tree.op]} ${name(tree.right)}`}
                onclick={() => press(tree)}
              >
                <span class:caret={value === null && tree.op === '^'}><Tex math={value !== null ? show(value) : SIGN[tree.op]} /></span>
              </button>
            {:else}
              <span class="node" class:op={value === null} class:worked={'minus' in tree && value !== null} style:left="{x}px" style:top="{y}px">
                <Tex math={value === null ? '-' : show(value)} />
              </span>
            {/if}
          {/each}
        </div>
      </div>
      <div class="working" style:min-height="{operations + 1}lh" aria-live="polite">
        <!-- Parsed again, because the tree above fills in with answers. -->
        <span><Tex math={write(parse(source)).tex} /></span>
        {#each lines as line, i (i)}
          <span><Tex math="= {line}" /></span>
        {/each}
      </div>
    {:else}
      <p>{parsed.problem}</p>
    {/if}
  </div>

  {#if !expression}
    <p>Same numbers in the same order, grouped five ways:</p>
    <div class="groupings">
      {#each GROUPINGS as grouping (grouping)}
        <button type="button" class="button plain" aria-pressed={source === grouping} onclick={() => load(grouping)}>
          <Tex math={write(parse(grouping)).tex} />
          <span class="answer"><Tex math="= {answers[grouping] ?? '{?}'}" /></span>
        </button>
      {/each}
    </div>
  {/if}
  <label>
    <span>Or type your own. Use <code>*</code> for times and <code>^</code> for a power.</span>
    <input type="text" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" value={source} oninput={(e) => load(e.currentTarget.value)} />
  </label>
</div>

<style>
  .widget {
    display: grid;
    gap: 0.75rem;
    padding: clamp(1rem, 3vw, 1.5rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
  }
  .widget p {
    margin: 0;
  }
  .stage {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-around;
    gap: 1.25rem 2.5rem;
    min-width: 0;
    padding: 1.25rem;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .scroll {
    max-width: 100%;
    overflow-x: auto;
    padding: 6px;
  }
  .tree {
    position: relative;
  }
  line {
    stroke: var(--site-fg-muted);
    stroke-width: 1.5;
  }
  .node {
    position: absolute;
    display: grid;
    place-items: center;
    min-width: 44px;
    height: 44px;
    padding: 0 0.4rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--demo-card);
    color: var(--site-fg);
    font-size: 1.125rem;
    line-height: 1;
    transform: translate(-50%, -50%);
  }
  .op { border-radius: var(--radius-pill); }
  button.op { cursor: pointer; }
  .op.ready {
    border: 2.5px solid var(--ink-orange);
    box-shadow: 0 0 0 5px color-mix(in srgb, var(--ink-orange) 22%, transparent);
  }
  .node.worked {
    border-color: var(--ink-sea);
    border-radius: var(--radius-md);
    color: var(--ink-sea-text);
    cursor: default;
  }
  /* The glyph sits at the top of its line. */
  .caret {
    font-size: 1.5rem;
    transform: translateY(0.2em);
  }
  .working {
    display: grid;
    align-content: start;
    line-height: 2.2rem;
    font-size: 1.125rem;
  }
  .groupings {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }
  .groupings .button {
    padding-inline: 1rem;
  }
  .groupings .button[aria-pressed='true'] {
    border-color: var(--river);
  }
  .answer {
    min-width: 3.1rem;
    text-align: left;
    color: var(--ink-sea-text);
  }
  label {
    display: grid;
    gap: 0.35rem;
  }
  input {
    width: 100%;
    min-height: 48px;
    padding: 0 0.9rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--input-bg);
    color: var(--site-fg);
    font-family: var(--font-mono);
    font-size: 1.0625rem;
  }
  @media (max-width: 560px) {
    .stage { padding: 1rem 0.75rem; }
    .working { flex-basis: 100%; }
    .groupings { display: grid; grid-template-columns: 1fr 1fr; }
    .groupings .button { flex-direction: column; gap: 0; padding: 0.4rem 0.5rem; }
    .answer { text-align: center; }
  }
</style>
