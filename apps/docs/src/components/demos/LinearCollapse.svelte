<script lang="ts">
  /**
   * Layers against one matrix. The dashed shape has been through all the layers,
   * and the learner drags a single matrix until it does the same. With a ReLU
   * between the layers that stops working.
   */
  import { cubicInOut } from 'svelte/easing';
  import { prefersReducedMotion, Tween } from 'svelte/motion';
  import { untrack } from 'svelte';
  import { Coordinates, Mafs, MovablePoint, Polygon, Text, Vector, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { CHART, apply, bothInChart, fmt, gridAlong, labelSpot, lineThrough, sides, type Matrix, type Segment } from './row-vectors';

  interface Props {
    /**
     * match  find the one matrix that does what the layers do
     * relu   the same two layers, with a ReLU to switch on between them
     */
    show?: 'match' | 'relu';
  }
  let { show = 'match' }: Props = $props();

  type Layer = readonly (readonly number[])[];
  /**
   * Two numbers in, four in the middle, two out. With a ReLU in the middle this
   * leaves [1, 0] and [0, 1] alone but sends [1, 1] to [2, 1], which no matrix can do.
   */
  const TWO: Layer[] = [
    [[1, -1, 1, -1], [-1, 1, 1, -1]],
    [[0, -0.5], [-1, 0.5], [1, 0.5], [-0.5, 0]],
  ];
  const FIVE: Layer[] = [
    [[1, 0], [1, 1]],
    [[1, 1], [1, -1]],
    [[0, -1], [1, 0]],
    [[-1, -1], [-1, 0]],
    [[1, 1], [-1, 1]],
  ];
  const IDENTITY: Matrix = [[1, 0], [0, 1]];

  let layers = $state.raw(TWO);
  const count = $derived(layers.flat(2).length);

  // relu
  let relu = $state(false);
  /** What a negative number in the middle is multiplied by. It goes from 1 to 0 as the ReLU comes in, so you see the fold. */
  const kept = new Tween(1, { easing: cubicInOut });
  function flip() {
    relu = !relu;
    kept.set(relu ? 0 : 1, { duration: prefersReducedMotion.current ? 0 : 700 });
  }

  const through = (row: readonly number[], layer: Layer) => layer[0].map((_, j) => row.reduce((sum, v, i) => sum + v * layer[i][j], 0));
  function stack(p: Vec2, negatives: number): Vec2 {
    const [first, ...rest] = layers;
    const [x, y] = rest.reduce((row, layer) => through(row.map((v) => (v < 0 ? v * negatives : v)), layer), through(p, first));
    return [x, y];
  }
  /** The image of a straight line: its two ends, and every spot where a number in the middle changes sign and bends it. */
  function bent(p: Vec2, q: Vec2): Vec2[] {
    const [from, to] = [through(p, layers[0]), through(q, layers[0])];
    const stops = from.flatMap((a, k) => (a * to[k] < 0 ? [a / (a - to[k])] : [])).sort((a, b) => a - b);
    return [0, ...stops, 1].map((t) => stack([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])], kept.current));
  }
  const outline = (shape: readonly Vec2[]) => shape.flatMap((p, k) => bent(p, shape[(k + 1) % shape.length]).slice(0, -1));

  // An F has no symmetry, so a flipped plane cannot pass for a turned one.
  const SQUARE: Vec2[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const LETTER: Vec2[] = [[0.28, 0.18], [0.28, 0.82], [0.76, 0.82], [0.76, 0.68], [0.43, 0.68], [0.43, 0.56], [0.67, 0.56], [0.67, 0.42], [0.43, 0.42], [0.43, 0.18]];
  const under = (m: Matrix, points: Vec2[]) => points.map((p) => apply(p, m));

  /** Where the layers send the grid lines to the right of 0 and above it, where the square is. */
  const grid = $derived.by(() => {
    if (show !== 'relu') return '';
    const lines: Vec2[][] = [];
    for (let k = 0; k <= 5; k++) lines.push(bent([k, 0], [k, 5]), bent([0, k], [5, k]));
    return lines.map((points) => `M${points.map((p) => p.join(' ')).join('L')}`).join('');
  });

  /** Where [1, 0] and [0, 1] land: the rows of the learner's matrix. */
  const [startI, startJ] = untrack(() => (show === 'relu' ? [stack([1, 0], 1), stack([0, 1], 1)] : IDENTITY));
  const i = $state({ x: startI[0], y: startI[1] });
  const j = $state({ x: startJ[0], y: startJ[1] });
  const M = $derived<Matrix>([[i.x, i.y], [j.x, j.y]]);
  const besideI = bothInChart(() => [i.x, i.y]);
  const besideJ = bothInChart(() => [j.x, j.y]);

  const corners = $derived(
    SQUARE.map((p) => {
      const wanted = stack(p, relu ? 0 : 1);
      const got = apply(p, M);
      return { at: stack(p, kept.current), fits: Math.hypot(wanted[0] - got[0], wanted[1] - got[1]) < 1e-9 };
    }),
  );
  const fitting = $derived(corners.filter((c) => c.fits).length);

  let best = $state(0);
  let matched = $state(false);
  let stage: HTMLDivElement;
  $effect(() => {
    if (show === 'relu') {
      best = relu ? Math.max(untrack(() => best), fitting) : 0;
    } else if (fitting === 4 && !untrack(() => matched)) {
      matched = true;
      celebrateCorrect(stage);
    }
  });
  function nextRound() {
    layers = layers === TWO ? FIVE : TWO;
    matched = false;
    [i.x, i.y] = IDENTITY[0];
    [j.x, j.y] = IDENTITY[1];
  }

  const lines = $derived.by((): Segment[] => [
    lineThrough(M[0]),
    lineThrough(M[1]),
    ...[SQUARE, LETTER].flatMap((shape) => [...sides(under(M, shape)), ...sides(outline(shape))]),
  ]);
  const iName = $derived(labelSpot(M[0], lines));
  const jName = $derived(labelSpot(M[1], [...lines, [iName, iName]]));

  const WORDS: Record<number, string> = { 2: 'Two', 5: 'Five' };
</script>

{#snippet matrix(rows: Layer, yours = false)}
  <span class="matrix" style:grid-template-columns="repeat({rows[0].length}, auto)">
    {#each rows as row, r (r)}
      {#each row as v, c (c)}<b class={yours ? (r ? 'red' : 'sea') : ''}>{fmt(v, yours || v % 1 ? 1 : 0)}</b>{/each}
    {/each}
  </span>
{/snippet}

<div class="widget">
  <p class="try">
    {#if show === 'relu'}
      Your matrix already does what the two layers do. Switch on the ReLU, then try to match them again.
    {:else}
      The dashed shape has been through {WORDS[layers.length].toLowerCase()} layers. Drag the two arrows until one matrix does the same.
    {/if}
  </p>

  <div class="stage" bind:this={stage}>
    <Mafs {...CHART} label="The square after your matrix, and dashed, the square after all the layers">
      <Coordinates.Cartesian />
      {#if show === 'relu'}
        <path d={grid} class="grid" stroke="var(--ink-teal)" stroke-opacity="0.45" />
      {:else}
        <path {...gridAlong(M[0], M[1])} class="grid" stroke="var(--ink-sea)" />
        <path {...gridAlong(M[1], M[0])} class="grid" stroke="var(--ink-red)" />
      {/if}

      <Polygon points={under(M, SQUARE)} color="var(--site-fg-muted)" weight={1.5} fillColor="var(--ink-sun)" fillOpacity={0.35} />
      <Polygon points={under(M, LETTER)} color="var(--site-fg)" weight={1} fillColor="var(--site-fg)" fillOpacity={0.8} />
      <Polygon points={outline(SQUARE)} color="var(--ink-teal)" weight={2.5} svg={{ 'stroke-dasharray': '7 5' }} />
      <Polygon points={outline(LETTER)} color="var(--ink-teal)" weight={1.5} svg={{ 'stroke-dasharray': '4 3' }} />

      <Vector tail={[0, 0]} tip={M[0]} color="var(--ink-sea)" weight={3} />
      <Vector tail={[0, 0]} tip={M[1]} color="var(--ink-red)" weight={3} />
      {#if show === 'relu'}
        {#each corners as { at, fits }, k (k)}
          <circle cx={at[0]} cy={at[1]} r="0.09" class={['corner', { fits }]} />
        {/each}
      {/if}
      <MovablePoint bind:x={i.x} bind:y={i.y} constrain={besideJ} color="var(--ink-sea)" label="Where i-hat lands, row 1" />
      <MovablePoint bind:x={j.x} bind:y={j.y} constrain={besideI} color="var(--ink-red)" label="Where j-hat lands, row 2" />
      {#if M[0].some(Boolean)}<Text x={iName[0]} y={iName[1]} latex="\hat\imath" color="var(--ink-sea-text)" size={20} />{/if}
      {#if M[1].some(Boolean)}<Text x={jName[0]} y={jName[1]} latex="\hat\jmath" color="var(--ink-red-text)" size={20} />{/if}
    </Mafs>
  </div>

  <div class="versus">
    <figure>
      <figcaption class="teal">{WORDS[layers.length]} layers, {count} numbers</figcaption>
      <div class="row">
        {#each layers as layer, k (k)}
          {#if k > 0}
            {#if show === 'relu'}<button type="button" aria-pressed={relu} onclick={flip}>ReLU</button>{:else}<span>@</span>{/if}
          {/if}
          {@render matrix(layer)}
        {/each}
      </div>
    </figure>
    <figure>
      <figcaption>Your matrix, 4 numbers</figcaption>
      <div class="row">{@render matrix(M, true)}</div>
    </figure>
  </div>

  <p class="status" role="status">
    {#if show === 'relu'}
      {#if relu}
        {fitting} of the 4 corners fit. {best === 3 ? 'One always gets away.' : 'Can you get them all?'}
      {:else if fitting === 4}
        All 4 corners fit, and so does everything else.
      {:else}
        {fitting} of the 4 corners fit.
      {/if}
    {:else if matched}
      Same shape, so one matrix did the work of {WORDS[layers.length].toLowerCase()}.
      <button type="button" onclick={nextRound}>{layers === TWO ? 'Now five layers' : 'Back to two'}</button>
    {:else}
      Not the same yet.
    {/if}
  </p>
</div>

<style>
  .widget {
    display: grid;
    gap: 0.9rem;
    padding: clamp(0.9rem, 2.5vw, 1.4rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
  }
  p, figure { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  .grid {
    fill: none;
    stroke-width: 1.25;
    vector-effect: non-scaling-stroke;
  }
  .corner {
    fill: var(--demo-stage);
    stroke: var(--ink-teal);
    stroke-width: 2.5;
    vector-effect: non-scaling-stroke;
  }
  .corner.fits { fill: var(--ink-teal); }

  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }
  .teal { color: var(--ink-teal-text); }
  b { font-weight: 600; white-space: nowrap; }

  .versus { display: flex; flex-wrap: wrap; gap: 0.9rem 2.5rem; }
  figcaption { margin-bottom: 0.4rem; font-weight: 600; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
  .matrix {
    position: relative;
    display: grid;
    justify-items: end;
    gap: 0.1rem 0.8rem;
    padding: 0.2rem 0.7rem;
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    line-height: 1.6;
  }
  .matrix::before, .matrix::after {
    content: '';
    position: absolute;
    inset-block: 0;
    width: 0.4rem;
    border: 2px solid var(--site-fg-muted);
  }
  .matrix::before { left: 0; border-right: 0; }
  .matrix::after { right: 0; border-left: 0; }

  button {
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  button:hover { border-color: var(--river); }
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  .status { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem 1rem; min-height: 2.75rem; }
</style>
