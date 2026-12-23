<script lang="ts">
  /**
   * Draws how an expression groups. The learner works it out one operation at
   * a time, in any order the tree allows.
   *   <ExpressionTreeBuilder />                                    one expression, bracketed five ways
   *   <ExpressionTreeBuilder groupings={['-2^2', '(-2)^2']} />     another one, bracketed these ways
   *   <ExpressionTreeBuilder expression="10 - 4 + 3" />            nothing to choose from
   */
  import { Tex } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { speak } from '../../lib/speak';
  import { spoken } from './algebra';
  import { boxWidth, draw, isBranch, parse, show, SIGN, trouble, valueOf, WORDS, work, write, type Branch, type Drawing, type Tree } from './expression';

  interface Props {
    expression?: string;
    /** The same numbers and signs in the same order, with the brackets in different places. */
    groupings?: string[];
  }
  /** Every way there is to bracket this one. */
  const FIVE_WAYS = ['1 + 3 * 2^2', '(1 + 3) * 2^2', '1 + (3 * 2)^2', '(1 + 3 * 2)^2', '((1 + 3) * 2)^2'];
  let { expression, groupings = expression ? [expression] : FIVE_WAYS }: Props = $props();

  const pills = groupings.map((source) => {
    const tree = parse(source);
    const { tex } = write(tree);
    return { source, tex, words: speak(tex), drawing: draw(tree) };
  });

  let source = $state(groupings[0]);
  /** The last thing in the box that made sense. Half an expression has no tree yet. */
  let tree: Tree = $state.raw(parse(groupings[0]));
  /** What's wrong with what is in the box now. */
  let problem = $state('');
  let done: Map<Tree, number> = $state.raw(new Map());
  let lines: string[] = $state([]);
  let note = $state('');
  /** What each expression came to, once they have worked it out. */
  let answers: Record<string, string> = $state({});
  let stage: HTMLDivElement;

  const drawing = $derived(draw(tree));
  const operations = ({ spots }: Drawing) => spots.filter((s) => isBranch(s.tree)).length;
  // There's always room for the biggest of them, so the box they're typing in stays where it is.
  const tallest = $derived(Math.max(drawing.height, ...pills.map((p) => p.drawing.height)));
  const longest = $derived(Math.max(operations(drawing), ...pills.map((p) => operations(p.drawing))) + 1);
  /** Px in the drawing. With large type they get larger than real ones. */
  const px = (n: number) => `calc(${n} * var(--unit))`;
  const isReady = (at: Branch) => valueOf(at, done) === null && valueOf(at.left, done) !== null && valueOf(at.right, done) !== null;
  const name = (at: Tree) => (valueOf(at, done) === null ? 'a branch' : spoken(show(valueOf(at, done)!)));

  function load(next: string) {
    source = next;
    try {
      tree = parse(next);
    } catch (e) {
      problem = next.trim() ? (e as Error).message : 'Type an expression to see its tree.';
      return;
    }
    problem = '';
    done = new Map();
    lines = [];
    note = '';
  }

  function press(at: Branch) {
    if (valueOf(at, done) !== null) return;
    if (!isReady(at)) {
      note = 'Not yet. That one is waiting for a branch below it.';
      return;
    }
    const l = valueOf(at.left, done)!;
    const r = valueOf(at.right, done)!;
    note = trouble(at.op, l, r);
    if (note) return;
    done = new Map(done).set(at, work(at.op, l, r));
    lines.push(write(tree, done).tex);
    const answer = valueOf(tree, done);
    if (answer === null) return;
    if (!(source in answers)) celebrateCorrect(stage);
    answers[source] = show(answer);
    const isLast = groupings.every((g) => g in answers);
    if (groupings.length === 1 || !groupings.includes(source)) note = 'Done.';
    else note = isLast ? "Done, and that's all of them." : 'Done. Now try another one.';
  }
</script>

<div class="widget">
  <p class="try">Press an orange operation to work it out.</p>

  {#if groupings.length > 1}
    <div class="groupings" role="group" aria-label="Where the brackets go">
      {#each pills as { source: typed, tex, words } (typed)}
        {@const answer = answers[typed]}
        <button type="button" class="pill" aria-pressed={source === typed} aria-label="{words}{answer ? `, which is ${spoken(answer)}` : ''}" onclick={() => load(typed)}>
          <span><Tex math={tex} /></span>
          <span class="answer"><Tex math="= {answer ?? '{?}'}" /></span>
        </button>
      {/each}
    </div>
  {/if}

  <div class={['stage', { old: problem }]} bind:this={stage} inert={problem !== ''}>
    <div class="scroll">
      <div class="tree" style:--wide={drawing.width} style:width={px(drawing.width)} style:height={px(tallest)}>
        <svg viewBox="0 0 {drawing.width} {drawing.height}" aria-hidden="true">
          {#each drawing.twigs as { from, to } (to)}
            <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
          {/each}
        </svg>
        {#each drawing.spots as { tree: at, x, y } (at)}
          {@const value = valueOf(at, done)}
          {#if isBranch(at)}
            <button
              type="button"
              class={['node op', { ready: isReady(at), worked: value !== null }]}
              style:left={px(x)}
              style:top={px(y)}
              style:width={px(boxWidth(value))}
              aria-disabled={value !== null}
              aria-label={value !== null ? `Comes to ${name(at)}` : `${name(at.left)} ${WORDS[at.op]} ${name(at.right)}`}
              onclick={() => press(at)}
            >
              <span class={{ caret: value === null && at.op === '^' }}><Tex math={value !== null ? show(value) : SIGN[at.op]} /></span>
            </button>
          {:else}
            <span class={['node', { op: value === null, worked: 'minus' in at && value !== null }]} style:left={px(x)} style:top={px(y)} style:width={px(boxWidth(value))}>
              <Tex math={value === null ? '-' : show(value)} />
            </span>
          {/if}
        {/each}
      </div>
    </div>
    <div class="working" style:min-height="{longest}lh" aria-live="polite">
      <span><Tex math={write(tree).tex} /></span>
      {#each lines as line, i (i)}
        <span><Tex math="= {line}" /></span>
      {/each}
    </div>
  </div>
  <p class="note" role="status">{problem || note}</p>

  <label>
    <span>Or type your own. Use <code>*</code> for times and <code>^</code> for a power.</span>
    <input class="textbox" type="text" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" value={source} oninput={(e) => load(e.currentTarget.value)} />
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
  .try { font-weight: 600; line-height: 1.5; }
  .groupings {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  /* It only wraps when a whole row is too narrow for it. */
  .groupings .pill {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0 0.4rem;
  }
  /* KaTeX hangs an exponent on empty boxes that reach out of it. They'd catch the presses meant for whatever is above or below. */
  .widget :global(.katex .vlist > span) { pointer-events: none; }
  .answer {
    min-width: 3.1rem;
    text-align: left;
  }
  .pill[aria-pressed='false'] .answer { color: var(--ink-sea-text); }
  .stage {
    container-type: inline-size;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-around;
    gap: 1.25rem 2.5rem;
    min-width: 0;
    padding: 1.25rem;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
    transition: opacity var(--motion-fast) var(--ease-out);
  }
  .stage.old { opacity: 0.45; }
  /* The padding is room for the focus ring. */
  .scroll {
    max-width: 100%;
    overflow-x: auto;
    padding: 5px;
  }
  /* Grows with the type for as long as it fits, and never gets smaller than usual. */
  .tree {
    --unit: max(1px, min(0.0625rem, (100cqw - 10px) / var(--wide)));
    position: relative;
    font-size: calc(18 * var(--unit));
  }
  svg {
    display: block;
    width: 100%;
  }
  line {
    stroke: var(--site-fg-muted);
    stroke-width: 1.5;
  }
  .node {
    position: absolute;
    display: grid;
    place-items: center;
    height: calc(44 * var(--unit));
    padding: 0;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--demo-card);
    color: var(--site-fg);
    font-size: inherit;
    line-height: 1;
    transform: translate(-50%, -50%);
  }
  .op { border-radius: var(--radius-pill); }
  button.op { cursor: pointer; }
  .op.ready { border: 3px solid var(--ink-orange); }
  .node.worked {
    border-color: var(--ink-sea);
    border-radius: var(--radius-md);
    color: var(--ink-sea-text);
    cursor: default;
  }
  /* The glyph sits at the top of its line. */
  .caret {
    font-size: 1.35em;
    transform: translateY(0.2em);
  }
  .working {
    display: grid;
    align-content: start;
    line-height: 2.2rem;
    font-size: 1.125rem;
  }
  .note { min-height: 1lh; }
  label {
    display: grid;
    gap: 0.35rem;
  }
  .textbox { width: 100%; }
  @media (max-width: 560px) {
    .stage { padding: 1rem 0.75rem; }
    .working { flex-basis: 100%; }
    .groupings .pill { flex: 1 1 auto; padding-inline: 0.5rem; }
    .answer { min-width: 0; }
    .note { min-height: 2lh; }
  }
</style>
