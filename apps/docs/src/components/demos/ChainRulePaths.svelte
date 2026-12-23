<script lang="ts">
  /**
   * Slopes through a network: multiply along a path, add across paths.
   *   fork    one input feeds two machines, and both feed the output
   *   tables  two machines in a row, each with a table of slopes, and the table of both together
   */
  import { Coordinates, Line, Mafs, MovablePoint, Plot, Tex, type Vec2 } from 'svelte-mafs';
  import { clamp, factor, fmt, tenths } from './row-vectors';

  interface Props {
    show?: 'fork' | 'tables';
  }
  const { show = 'fork' }: Props = $props();

  /** What travels along each path: sea through the upper machine, red through the lower. */
  const PATHS = ['sea', 'red'] as const;

  // --- fork: u = x², v = 3 − x, z = uv
  let x = $state(1);
  const u = $derived(x * x);
  const v = $derived(3 - x);
  const z = (at: number) => at * at * (3 - at);
  const viaU = $derived(2 * x * v);
  const viaV = $derived(-u);
  const onCurve = ([px]: Vec2): Vec2 => {
    const to = clamp(tenths(px), 0, 3);
    return [to, z(to)];
  };

  // --- tables: one row per output, one column per input
  /** u₁ = 2x₁ + 3x₂ and u₂ = −x₁ + 4x₂. */
  const FIRST = [[2, 3], [-1, 4]];
  /** y₁ = 5u₁ + 2u₂ and y₂ = u₁ − 3u₂. */
  const SECOND = [[5, 2], [1, -3]];
  const both = (i: number, j: number) => SECOND[i][0] * FIRST[0][j] + SECOND[i][1] * FIRST[1][j];
  let filled = $state([[false, false], [false, false]]);
  /** The box being looked at: which output, which input. */
  let picked = $state<{ i: number; j: number } | null>(null);
  function pick(i: number, j: number) {
    filled[i][j] = true;
    picked = { i, j };
  }

  /** Spots in percent of the graph. */
  const [LEFT, MIDDLE, RIGHT] = [11, 48, 85];
  const [TOP, BOTTOM] = [20, 80];
  const ROWS = [TOP, BOTTOM];
  type Ink = (typeof PATHS)[number] | null;
  /** A wire, the slope written on it, and where that goes. Two wires that cross need theirs off the middle. */
  const wire = (from: Vec2, to: Vec2, slope: string, ink: Ink) => {
    const along = show === 'tables' && from[1] !== to[1] ? 0.34 : 0.5;
    return { from, to, slope, ink, spot: [from[0] + along * (to[0] - from[0]), from[1] + along * (to[1] - from[1])] };
  };
  const wires = $derived.by(() => {
    if (show === 'fork') {
      return [
        wire([LEFT, 50], [MIDDLE, TOP], fmt(2 * x), 'sea'),
        wire([MIDDLE, TOP], [RIGHT, 50], fmt(v), 'sea'),
        wire([LEFT, 50], [MIDDLE, BOTTOM], '−1', 'red'),
        wire([MIDDLE, BOTTOM], [RIGHT, 50], fmt(u, 2), 'red'),
      ];
    }
    return [0, 1].flatMap((k) =>
      [0, 1].flatMap((end) => [
        wire([LEFT, ROWS[end]], [MIDDLE, ROWS[k]], fmt(FIRST[k][end], 0), picked?.j === end ? PATHS[k] : null),
        wire([MIDDLE, ROWS[k]], [RIGHT, ROWS[end]], fmt(SECOND[end][k], 0), picked?.i === end ? PATHS[k] : null),
      ]),
    );
  });
</script>

{#snippet node(at: Vec2, math: string, value = '', kind = '')}
  <div class="node {kind}" style:left="{at[0]}%" style:top="{at[1]}%">
    <Tex {math} />
    {#if value}<strong>{value}</strong>{/if}
  </div>
{/snippet}

{#snippet table(rows: string, columns: string, numbers: number[][], lit: (row: number, column: number) => Ink)}
  <div class="table">
    <span></span>
    {#each [1, 2] as n (n)}<Tex math={`${columns}_${n}`} />{/each}
    {#each numbers as row, i (i)}
      <Tex math={`${rows}_${i + 1}`} />
      {#each row as number, j (j)}<b class={lit(i, j)}>{fmt(number, 0)}</b>{/each}
    {/each}
  </div>
{/snippet}

<div class="widget">
  <p class="try">
    {#if show === 'fork'}
      Drag the point along the curve. Where do the two paths cancel?
    {:else}
      Tap the four empty boxes. Which numbers does each one use?
    {/if}
  </p>

  <div class={['graph', { short: show === 'tables' }]}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {#each wires as { from, to, ink }, i (i)}
        <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} class={['wire', ink]} />
      {/each}
    </svg>
    {#each wires as { slope, ink, spot }, i (i)}
      <span class={['slope', ink]} style:left="{spot[0]}%" style:top="{spot[1]}%">{slope}</span>
    {/each}
    {#if show === 'fork'}
      {@render node([LEFT, 50], 'x', fmt(x), 'orange')}
      {@render node([MIDDLE, TOP], 'u = x^2', fmt(u, 2))}
      {@render node([MIDDLE, BOTTOM], 'v = 3 - x', fmt(v))}
      {@render node([RIGHT, 50], 'z = uv', fmt(z(x), 2))}
    {:else}
      {#each [1, 2] as n (n)}
        {@render node([LEFT, ROWS[n - 1]], `x_${n}`)}
        {@render node([MIDDLE, ROWS[n - 1]], `u_${n}`)}
        {@render node([RIGHT, ROWS[n - 1]], `y_${n}`)}
      {/each}
    {/if}
  </div>

  {#if show === 'fork'}
    <div class="below">
      <dl class="sum">
        <div><dt>through <Tex math="u" /></dt><dd>{fmt(2 * x)} × {fmt(v)}</dd><dd class="sea">{fmt(viaU, 2)}</dd></div>
        <div><dt>through <Tex math="v" /></dt><dd>−1 × {fmt(u, 2)}</dd><dd class="red">{fmt(viaV, 2)}</dd></div>
        <div class="total" aria-live="polite"><dt>slope of <Tex math="z" /></dt><dd></dd><dd class="orange">{fmt(viaU + viaV, 2)}</dd></div>
      </dl>
      <div class="stage">
        <Mafs width={340} height={210} viewBox={{ x: [-0.35, 3.3], y: [-1.2, 5.4] }} preserveAspectRatio={false} label="z as x moves, with its tangent line">
          <Coordinates.Cartesian xAxis={false} yAxis={false} />
          <Plot.OfX y={z} domain={[-0.35, 3.3]} color="var(--site-fg-muted)" weight={2.5} />
          <Line.ThroughPoints point1={[x, z(x)]} point2={[x + 1, z(x) + viaU + viaV]} color="var(--ink-orange)" weight={2} />
          <Coordinates.Cartesian grid={false} />
          <MovablePoint bind:x y={z(x)} constrain={onCurve} color="var(--ink-orange)" label="Point on the curve" />
        </Mafs>
      </div>
    </div>
  {:else}
    <div class="tables">
      {@render table('y', 'u', SECOND, (i, k) => (picked?.i === i ? PATHS[k] : null))}
      <span class="sign">×</span>
      {@render table('u', 'x', FIRST, (k, j) => (picked?.j === j ? PATHS[k] : null))}
      <span class="sign">=</span>
      <div class="table">
        <span></span>
        {#each [1, 2] as n (n)}<Tex math={`x_${n}`} />{/each}
        {#each [0, 1] as i (i)}
          <Tex math={`y_${i + 1}`} />
          {#each [0, 1] as j (j)}
            <button type="button" aria-pressed={picked?.i === i && picked.j === j} aria-label={`Slope of y${i + 1} when x${j + 1} moves${filled[i][j] ? `: ${both(i, j)}` : ''}`} onclick={() => pick(i, j)}>{filled[i][j] ? fmt(both(i, j), 0) : ''}</button>
          {/each}
        {/each}
      </div>
    </div>
    <p class="working" role="status">
      {#if picked}
        <span class="sea">{fmt(SECOND[picked.i][0], 0)} × {factor(FIRST[0][picked.j], 0)}</span> +
        <span class="red">{factor(SECOND[picked.i][1], 0)} × {factor(FIRST[1][picked.j], 0)}</span> =
        <strong>{fmt(both(picked.i, picked.j), 0)}</strong>
      {/if}
    </p>
  {/if}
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
    font-variant-numeric: tabular-nums;
  }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  strong { font-variant-numeric: tabular-nums; }

  .graph {
    position: relative;
    height: 230px;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .short { height: 180px; }
  .graph svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .wire { stroke: color-mix(in srgb, var(--site-fg) 45%, var(--demo-stage)); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
  .wire.sea { stroke: var(--ink-sea); stroke-width: 4; }
  .wire.red { stroke: var(--ink-red); stroke-width: 4; }
  .node, .slope { position: absolute; transform: translate(-50%, -50%); white-space: nowrap; }
  .node {
    display: grid;
    justify-items: center;
    min-width: 2.75rem;
    padding: 0.35rem 0.45rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-lg);
    background: var(--demo-card);
    line-height: 1.3;
  }
  .node.orange strong { color: var(--ink-orange-text); }
  .slope {
    padding: 0 0.25rem;
    border-radius: var(--radius-sm);
    background: var(--demo-stage);
    font-variant-numeric: tabular-nums;
    font-size: 0.9375rem;
  }
  .slope:is(.sea, .red) { font-weight: 700; }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }
  .orange { color: var(--ink-orange-text); }

  .below { display: grid; gap: 0.9rem 1.5rem; align-items: center; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  .sum { margin: 0; }
  .sum > div { display: grid; grid-template-columns: 6.5rem 1fr 4.5rem; align-items: baseline; padding: 0.2rem 0; }
  .sum .total { border-top: 1.5px solid var(--input-border); }
  .sum dt, .sum dd { margin: 0; }
  .sum dd { font-variant-numeric: tabular-nums; }
  .sum dd:last-child { font-size: 1.2rem; font-weight: 700; text-align: right; }

  .tables { display: flex; align-items: center; justify-content: center; gap: 0.6rem; }
  .table { display: grid; grid-template-columns: auto repeat(2, 1fr); place-items: center; gap: 2px 4px; }
  .table b, button {
    display: grid;
    place-items: center;
    min-width: 2.75rem;
    min-height: 2.75rem;
    border-radius: var(--radius-md);
    font-family: var(--font-mono);
    font-size: 1.05rem;
    font-weight: 400;
  }
  .table b { background: var(--site-surface); }
  .table b:is(.sea, .red) { font-weight: 700; box-shadow: inset 0 0 0 2px currentColor; }
  button { padding: 0; border: 1.5px solid var(--input-border); background: var(--demo-card); color: var(--site-fg); font-weight: 700; cursor: pointer; }
  button:hover { border-color: var(--river); }
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }
  .sign { padding-top: 1.4rem; font-size: 1.2rem; color: var(--site-fg-muted); }
  .working { min-height: 1.8rem; text-align: center; font-variant-numeric: tabular-nums; font-size: 1.1rem; }

  @media (min-width: 640px) {
    .below { grid-template-columns: 1fr 1fr; }
  }
  @media (max-width: 480px) {
    .sum > div { grid-template-columns: 5.5rem 1fr 4rem; }
    /* On the smallest phones the answer goes on a line of its own. */
    .tables { flex-wrap: wrap; gap: 0.25rem; }
    .table { gap: 2px; font-size: 0.875rem; }
    .table b { min-width: 1.75rem; font-size: 0.9375rem; }
    button { min-width: 2.5rem; }
  }
</style>
