<script lang="ts">
  /**
   * Draws how an expression groups. The learner works it out one operation at
   * a time, in any order the tree allows.
   *   <ExpressionTreeBuilder />                        one expression, bracketed five ways
   *   <ExpressionTreeBuilder expression="-2^2" />      any other expression
   */
  import { Tex } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { isBranch, parse, show, SIGN, spoken, trouble, valueOf, work, write, type Branch, type Op, type Tree } from './expression';

  interface Props {
    expression?: string;
  }
  let { expression }: Props = $props();

  // The same numbers and signs in the same order, bracketed every way there is.
  const GROUPINGS = ['1 + 3 * 2^2', '(1 + 3) * 2^2', '1 + (3 * 2)^2', '(1 + 3 * 2)^2', '((1 + 3) * 2)^2'];
  const SAY: Record<Op, string> = { '+': 'plus', '-': 'minus', '*': 'times', '/': 'divided by', '^': 'to the power of' };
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
  const isReady = (tree: Branch) => valueOf(tree, done) === null && valueOf(tree.left, done) !== null && valueOf(tree.right, done) !== null;

  function load(next: string) {
    source = next;
    done = new Map();
    lines = [];
    note = '';
  }

  function press(tree: Branch) {
    if (valueOf(tree, done) !== null) return;
    if (!isReady(tree)) {
      note = 'Not yet. That one is waiting for a branch below it.';
      return;
    }
    const l = valueOf(tree.left, done)!;
    const r = valueOf(tree.right, done)!;
    note = trouble(tree.op, l, r);
    if (note) return;
    done = new Map(done).set(tree, work(tree.op, l, r));
    lines.push(write(parsed.tree!, done).tex);
    const answer = valueOf(parsed.tree!, done);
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
      const wide = Math.max(SIZE, 10 * spoken(valueOf(tree, done) ?? 0).length + 16);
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
  const name = (tree: Tree) => (valueOf(tree, done) === null ? 'a branch' : spoken(valueOf(tree, done)!));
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
            {@const value = valueOf(tree, done)}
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
