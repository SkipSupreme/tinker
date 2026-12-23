<script lang="ts">
  /**
   * Solve a·x + b = c by taking layers off x. Every move really happens to
   * both sides, so a poor choice leaves an equation that is true but worse.
   */
  import { Tex } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { frac, gcd, sum, term } from './algebra';

  /** Top and bottom, in lowest terms, with any minus sign on top. */
  type Fraction = [number, number];
  /** a·x + b = c, where `a` is a whole number or one over a whole number. */
  type Equation = { a: Fraction; b: Fraction; c: Fraction };
  type Move = { op: 'Add' | 'Subtract' | 'Multiply by' | 'Divide by'; by: Fraction };

  const ROUNDS: Equation[] = [
    { a: [2, 1], b: [5, 1], c: [17, 1] },
    { a: [4, 1], b: [-5, 1], c: [23, 1] },
    { a: [1, 2], b: [3, 1], c: [8, 1] },
    { a: [-3, 1], b: [2, 1], c: [14, 1] },
  ];
  const MOST = 200;

  function lowest(n: number, d: number): Fraction {
    const shared = gcd(n, d) * Math.sign(d);
    return [n / shared, d / shared];
  }
  const add = ([n, d]: Fraction, [m, e]: Fraction) => lowest(n * e + m * d, d * e);
  const times = ([n, d]: Fraction, [m, e]: Fraction) => lowest(n * m, d * e);
  const flip = ([n, d]: Fraction) => lowest(d, n);
  const size = ([n, d]: Fraction): Fraction => [Math.abs(n), d];
  const isOne = ([n, d]: Fraction) => n === d;

  function apply({ a, b, c }: Equation, { op, by }: Move): Equation {
    if (op === 'Add' || op === 'Subtract') {
      const change: Fraction = op === 'Add' ? by : [-by[0], by[1]];
      return { a, b: add(b, change), c: add(c, change) };
    }
    const factor = op === 'Multiply by' ? by : flip(by);
    return { a: times(a, factor), b: times(b, factor), c: times(c, factor) };
  }

  let round = $state(0);
  let moves: Move[] = $state([]);
  let stage: HTMLDivElement;

  const equations = $derived(moves.reduce((all, move) => [...all, apply(all[all.length - 1], move)], [ROUNDS[round]]));
  const now = $derived(equations[equations.length - 1]);
  const isSolved = ({ a, b }: Equation) => isOne(a) && b[0] === 0;
  const solved = $derived(isSolved(now));

  /** The number stuck to x, as in 2x or x/2. */
  const onX = ({ a }: Equation) => (a[1] === 1 ? a : flip(a));

  const offered = $derived.by((): Move[] => {
    if (solved) return [];
    const loose = size(now.b[0] === 0 ? onX(now) : now.b);
    const choices: Move[] = [{ op: 'Add', by: loose }, { op: 'Subtract', by: loose }];
    if (!isOne(now.a)) choices.push({ op: 'Multiply by', by: onX(now) }, { op: 'Divide by', by: onX(now) });
    return choices;
  });
  const tooBig = ({ a, b, c }: Equation) => [...a, ...b, ...c].some((n) => Math.abs(n) > MOST);

  function choose(move: Move) {
    const after = apply(now, move);
    // Going back to an equation they already had drops the detour.
    const seen = equations.findIndex((e) => left(e) === left(after));
    moves = seen >= 0 ? moves.slice(0, seen) : [...moves, move];
    if (isSolved(after)) celebrateCorrect(stage);
  }
  function go(to: number) {
    round = to;
    moves = [];
  }

  const left = ({ a, b }: Equation) =>
    sum(a[1] === 1 ? term(frac(...a), 'x') : `${a[0] < 0 ? '-' : ''}\\tfrac{x}{${a[1]}}`, frac(...b));
  const bracketed = (n: number) => (n < 0 ? `(${n})` : String(n));
  const plain = ([n, d]: Fraction) => `${n < 0 ? '−' : ''}${Math.abs(n)}${d === 1 ? '' : `/${d}`}`;

  /** What sits around x, from the inside out. */
  const layers = $derived.by(() => {
    const around = [];
    if (!isOne(now.a)) around.push(`${now.a[1] === 1 ? '\\times' : '\\div'} ${bracketed(onX(now)[0])}`);
    if (now.b[0] !== 0) around.push(`${now.b[0] < 0 ? '-' : '+'} ${frac(...size(now.b))}`);
    return around;
  });

  const says = $derived.by(() => {
    if (moves.length === 0) return 'Two layers, put on one after the other. Which one comes off first?';
    const before = equations[equations.length - 2];
    if (before.b[0] !== 0 && now.b[0] === 0) return 'The outside layer is off. One to go.';
    if (before.b[0] === 0 && now.b[0] !== 0) {
      const [did, undoes] = now.a[1] === 1 ? ['multiplying', 'dividing'] : ['dividing', 'multiplying'];
      return `Still true, but that put a new layer on. The ${plain(onX(now))} got there by ${did}, so ${undoes} is what takes it off.`;
    }
    if (isOne(now.a) && !isOne(before.a)) {
      const scaled = moves[moves.length - 1].op === 'Divide by' ? 'divided' : 'multiplied';
      return `Still true, and you can finish from here. The ${plain(size(before.b))} got ${scaled} as well, because a move hits everything on that side.`;
    }
    return 'Still true, but that made a layer thicker. The opposite move takes it off.';
  });

  const check = $derived.by(() => {
    const { a, b, c } = ROUNDS[round];
    const x = now.c[0];
    const inside = a[1] === 1 ? `${a[0]} \\times ${bracketed(x)}` : `\\tfrac{${x}}{${a[1]}}`;
    return `${sum(inside, frac(...b))} = ${frac(...c)}`;
  });
</script>

{#snippet wrapped(count: number)}
  {#if count === 0}
    <span class="x"><Tex math="x" /></span>
  {:else}
    <span class="layer" class:inner={count === 1 && !isOne(now.a)}>
      {@render wrapped(count - 1)}
      <Tex math={layers[count - 1]} />
    </span>
  {/if}
{/snippet}

<div class="widget">
  <p>Get <Tex math="x" /> on its own. Whatever you pick happens to both sides.</p>

  <div class="stage" bind:this={stage}>
    {@render wrapped(layers.length)}
    <Tex math="= {frac(...now.c)}" />
  </div>

  {#if solved}
    <p class="says">Put {plain(now.c)} back where <Tex math="x" /> was: <span class="check"><Tex math={check} />.</span> It works.</p>
  {:else}
    <div class="moves">
      {#each offered as move (move.op)}
        <button type="button" class="button plain" disabled={tooBig(apply(now, move))} onclick={() => choose(move)}>
          {move.op} {plain(move.by)}
        </button>
      {/each}
    </div>
    <p class="says" aria-live="polite">{says}</p>
  {/if}

  <div class="working">
    {#each equations as equation, i (i)}
      <span class="left"><Tex math={left(equation)} /></span>
      <Tex math="= {frac(...equation.c)}" />
      <span class="did">{moves[i] ? `${moves[i].op} ${plain(moves[i].by)}` : ''}</span>
    {/each}
  </div>

  <div class="buttons">
    {#if !solved}
      <button type="button" class="button quiet" disabled={moves.length === 0} onclick={() => (moves = moves.slice(0, -1))}>Undo</button>
    {:else if round < ROUNDS.length - 1}
      <button type="button" class="button plain" onclick={() => go(round + 1)}>Next equation</button>
    {:else}
      <span>That's all of them.</span>
      <button type="button" class="button quiet" onclick={() => go(0)}>Start again</button>
    {/if}
    <span class="count">{round + 1} of {ROUNDS.length}</span>
  </div>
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
    align-items: center;
    justify-content: center;
    gap: 0.75rem;
    min-width: 0;
    min-height: 9rem;
    padding: 1rem 0.5rem;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
    font-size: 1.375rem;
  }
  .layer,
  .x {
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
  }
  .layer {
    padding: 0.6rem 0.8rem 0.6rem 0.6rem;
    border: 2px solid var(--ink-teal);
    border-radius: var(--radius-lg);
    background: color-mix(in srgb, var(--ink-teal) 12%, transparent);
  }
  .layer.inner {
    border-color: var(--ink-sea);
    background: color-mix(in srgb, var(--ink-sea) 14%, var(--demo-stage));
  }
  .x {
    justify-content: center;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: var(--radius-md);
    background: var(--ink-sun);
    color: var(--mascot-ink);
  }
  .moves {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }
  .says { min-height: 3.4em; }
  .check { white-space: nowrap; }
  .working {
    display: grid;
    grid-template-columns: auto auto 1fr;
    align-items: center;
    gap: 0.5rem 0.4rem;
    font-size: 1.25rem;
  }
  .left { justify-self: end; }
  .did {
    padding-left: 1rem;
    font-size: 1rem;
    color: var(--site-fg-muted);
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem 1.25rem;
    min-height: 3.25rem;
  }
  .count {
    margin-left: auto;
    color: var(--site-fg-muted);
  }
  @media (max-width: 560px) {
    .moves { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .moves .button { padding-inline: 0.5rem; }
  }
</style>
