<script lang="ts">
  /**
   * Two ways through a network. Forward from an input gives a column of the
   * table of slopes, and backward from an output gives a row.
   *   table  fill the table in the fewest trips, for three shapes of network
   *   back   one trip back from a loss, by hand
   */
  import { Tex } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { factor, fmt } from './row-vectors';

  interface Props {
    show?: 'table' | 'back';
  }
  const { show = 'table' }: Props = $props();

  // --- table
  interface Network {
    says: string;
    inputs: string[];
    outputs: string[];
    /** Slopes on the wires, picked by hand. One row for each input, then one row for each node in the middle. */
    first: number[][];
    second: number[][];
  }
  const NETWORKS: Network[] = [
    {
      says: '4 inputs and 2 outputs',
      inputs: ['x_1', 'x_2', 'x_3', 'x_4'],
      outputs: ['y_1', 'y_2'],
      first: [[3, -1, 1], [1, -2, -1], [-1, 2, -1], [1, 1, 2]],
      second: [[-1, 1], [-2, 3], [-2, 1]],
    },
    {
      says: '2 inputs and 4 outputs',
      inputs: ['x_1', 'x_2'],
      outputs: ['y_1', 'y_2', 'y_3', 'y_4'],
      first: [[2, 3, 2], [2, 2, 2]],
      second: [[-2, 2, 2, -2], [-1, -2, -1, 2], [-1, -2, 1, 3]],
    },
    {
      says: '6 weights and 1 loss',
      inputs: ['w_1', 'w_2', 'w_3', 'w_4', 'w_5', 'w_6'],
      outputs: ['L'],
      first: [[1, 1, -1], [-1, -1, -2], [3, 1, 3], [2, 1, 2], [1, 3, -2], [-2, 3, 2]],
      second: [[-1], [1], [-1]],
    },
  ];
  const MIDDLE = [0, 1, 2];

  let round = $state(0);
  const { says, inputs, outputs, first, second } = $derived(NETWORKS[round]);
  /** Multiply along each path, add across the paths. */
  const slope = (i: number, j: number) => MIDDLE.reduce((sum, k) => sum + first[j][k] * second[k][i], 0);

  interface Trip {
    way: 'forward' | 'backward';
    /** The number of the input or output it starts from. */
    from: number;
  }
  let trips = $state<Trip[]>([]);
  const last = $derived(trips.at(-1));
  /** The trip that filled this box, if one did. */
  const filledBy = (i: number, j: number) => trips.find((trip) => trip.from === (trip.way === 'forward' ? j : i))?.way;
  const columnDone = (j: number) => outputs.every((_, i) => filledBy(i, j));
  const rowDone = (i: number) => inputs.every((_, j) => filledBy(i, j));
  const full = $derived(outputs.every((_, i) => rowDone(i)));
  // One missing row and one missing column would leave a box empty where they cross. So it takes every row or every column.
  const fewest = $derived(Math.min(inputs.length, outputs.length));

  let widget: HTMLDivElement;
  function go(way: Trip['way'], from: number) {
    trips.push({ way, from });
    if (full && trips.length === fewest) celebrateCorrect(widget);
  }
  function start(next: number) {
    round = next % NETWORKS.length;
    trips = [];
  }
  const count = (n: number) => `${n} ${n === 1 ? 'trip' : 'trips'}`;

  /** What each node in the middle carries on the last trip: one number. */
  const carried = (k: number) => (last ? (last.way === 'forward' ? first[last.from][k] : second[k][last.from]) : null);
  const spot = (k: number, of: number) => ((k + 0.5) / of) * 100;
  /** Is this wire part of the last trip? The side of the network it starts on lights up first. */
  const lit = (side: 'in' | 'out', end: number) => {
    if (!last) return null;
    const starts = last.way === 'forward' ? 'in' : 'out';
    return side !== starts || last.from === end ? `${last.way} ${side === starts ? '' : 'later'}` : null;
  };

  // --- back: p = w₁x₁ + w₂x₂ + b, then m = p − y, then L = m²
  const DATA = { x1: 2, x2: -1, y: 4 };
  const WEIGHTS = { w1: 1, w2: 3, b: 2 };
  const p = WEIGHTS.w1 * DATA.x1 + WEIGHTS.w2 * DATA.x2 + WEIGHTS.b;
  const m = p - DATA.y;
  interface Node {
    name: string;
    says: string;
    value: number;
    /** In percent of the graph. */
    at: [number, number];
    /** The node it feeds, and the slope of the wire between them. */
    into?: string;
    wire?: number;
  }
  const NODES: Node[] = [
    { name: 'L', says: 'L', value: m * m, at: [90, 50] },
    { name: 'm', says: 'm', value: m, at: [65, 50], into: 'L', wire: 2 * m },
    { name: 'p', says: 'p', value: p, at: [40, 50], into: 'm', wire: 1 },
    { name: 'w1', says: 'w_1', value: WEIGHTS.w1, at: [10, 17.5], into: 'p', wire: DATA.x1 },
    { name: 'w2', says: 'w_2', value: WEIGHTS.w2, at: [10, 50], into: 'p', wire: DATA.x2 },
    { name: 'b', says: 'b', value: WEIGHTS.b, at: [10, 82.5], into: 'p', wire: 1 },
  ];
  const WIRES = NODES.flatMap(({ name, at, into, wire }) => {
    const to = NODES.find((node) => node.name === into)?.at;
    return to ? [{ name, slope: wire!, from: at, to }] : [];
  });
  /** The slope of L for every node the trip has reached. */
  let signal = $state<Record<string, number>>({});
  let latest = $state<Node | null>(null);
  const ready = (node: Node) => !(node.name in signal) && (!node.into || node.into in signal);
  const home = $derived(NODES.every((node) => node.name in signal));
  function bring(node: Node) {
    signal[node.name] = node.into ? signal[node.into] * node.wire! : 1;
    latest = node;
    if (home) celebrateCorrect(widget);
  }
  function again() {
    signal = {};
    latest = null;
  }
</script>

<div class="widget" bind:this={widget}>
  <p class="try">
    {#if show === 'table'}
      Fill the table in as few trips as you can. Tap an input to go forward, or an output to go back.
    {:else}
      Start at the loss and tap your way back. The red number is the slope of <Tex math="L" /> at that spot.
    {/if}
  </p>

  {#if show === 'table'}
    <p class="round">Network {round + 1} of {NETWORKS.length}: {says}</p>
    <div class="pair">
      <div class="graph">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {#each MIDDLE as k (k)}
            {#each inputs as name, j (name)}<line x1="11" y1={spot(j, inputs.length)} x2="50" y2={spot(k, 3)} class="wire {lit('in', j)}" />{/each}
            {#each outputs as name, i (name)}<line x1="50" y1={spot(k, 3)} x2="89" y2={spot(i, outputs.length)} class="wire {lit('out', i)}" />{/each}
          {/each}
        </svg>
        {#each inputs as name, j (name)}
          <button
            type="button"
            class={['node', last?.way === 'forward' && last.from === j && 'forward']}
            style:left="11%"
            style:top="{spot(j, inputs.length)}%"
            disabled={columnDone(j)}
            aria-label={`Go forward from ${name.replace('_', '')}`}
            onclick={() => go('forward', j)}
          ><Tex math={name} /></button>
        {/each}
        {#each MIDDLE as k (k)}
          <span class={['node', 'middle', last?.way]} style:left="50%" style:top="{spot(k, 3)}%">{carried(k) === null ? '' : fmt(carried(k)!, 0)}</span>
        {/each}
        {#each outputs as name, i (name)}
          <button
            type="button"
            class={['node', last?.way === 'backward' && last.from === i && 'backward']}
            style:left="89%"
            style:top="{spot(i, outputs.length)}%"
            disabled={rowDone(i)}
            aria-label={`Go back from ${name.replace('_', '')}`}
            onclick={() => go('backward', i)}
          ><Tex math={name} /></button>
        {/each}
      </div>

      <div class="slopes" style:--columns={inputs.length}>
        <span></span>
        {#each inputs as name (name)}<Tex math={name} />{/each}
        {#each outputs as name, i (name)}
          <Tex math={name} />
          {#each inputs as input, j (input)}
            <b class={filledBy(i, j)}>{filledBy(i, j) ? fmt(slope(i, j), 0) : ''}</b>
          {/each}
        {/each}
      </div>
    </div>
    <div class="row">
      <p role="status">
        {#if full}
          Full in <strong>{count(trips.length)}</strong>. {trips.length > fewest ? `It can be done in ${fewest}.` : 'Nothing beats that.'}
        {:else}
          <strong>{count(trips.length)}</strong> so far
        {/if}
      </p>
      <div class="chips">
        <button type="button" class="pill" disabled={trips.length === 0} onclick={() => start(round)}>Empty it</button>
        <button type="button" class="pill" disabled={!full} onclick={() => start(round + 1)}>{round === NETWORKS.length - 1 ? 'Back to the first' : 'Next network'}</button>
      </div>
    </div>
  {:else}
    <div class="graph low">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {#each WIRES as { name, from, to } (name)}
          <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} class={['wire', name in signal && 'backward']} />
        {/each}
      </svg>
      {#each WIRES as { name, slope, from, to } (name)}
        <span class="slope" style:left="{(from[0] + to[0]) / 2}%" style:top="{(from[1] + to[1]) / 2}%">{fmt(slope, 0)}</span>
      {/each}
      {#each NODES as node (node.name)}
        <button
          type="button"
          class={['node', node.name in signal && 'backward']}
          style:left="{node.at[0]}%"
          style:top="{node.at[1]}%"
          disabled={!ready(node)}
          aria-label={`Bring the signal to ${node.name}`}
          onclick={() => bring(node)}
        ><Tex math={node.says} /><span class="value">{fmt(node.value, 0)}</span><strong>{node.name in signal ? fmt(signal[node.name], 0) : ''}</strong></button>
      {/each}
    </div>
    <p class="note"><Tex math="p = w_1x_1 + w_2x_2 + b" />, then <Tex math="m = p - y" />, then <Tex math="L = m^2" />. The data is <Tex math={`x_1 = ${DATA.x1}`} />, <Tex math={`x_2 = ${DATA.x2}`} />, <Tex math={`y = ${DATA.y}`} />.</p>
    <div class="row">
      <p role="status">
        {#if home}
          One trip, and both weights and the bias have their slope.
        {:else if latest?.into}
          {fmt(signal[latest.into], 0)} × {factor(latest.wire!, 0)} = <strong>{fmt(signal[latest.name], 0)}</strong>
        {:else if latest}
          <Tex math="L" /> moves 1 for 1 with itself, so it starts at <strong>1</strong>
        {/if}
      </p>
      <button type="button" class="pill" disabled={!latest} onclick={again}>Start over</button>
    </div>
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
  .round, .note { font-size: 0.9375rem; color: var(--site-fg-muted); }

  .pair { display: grid; gap: 1rem 1.25rem; align-items: center; }
  .graph {
    position: relative;
    height: 310px;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .low { height: 270px; }
  .graph svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .wire { stroke: color-mix(in srgb, var(--site-fg) 45%, var(--demo-stage)); stroke-width: 1.25; vector-effect: non-scaling-stroke; }
  .wire.forward { stroke: var(--ink-sea); stroke-width: 3.5; }
  .wire.backward { stroke: var(--ink-red); stroke-width: 3.5; }

  button { cursor: pointer; }
  button:disabled { cursor: default; }
  .node, .slope { position: absolute; transform: translate(-50%, -50%); }
  .node {
    display: grid;
    place-items: center;
    min-width: 2.75rem;
    min-height: 2.75rem;
    padding: 0.2rem 0.5rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-lg);
    background: var(--demo-card);
    color: var(--site-fg);
    line-height: 1.3;
  }
  button.node:hover:enabled { border-color: var(--river); }
  button.node:disabled:not(.forward, .backward) { border-style: dashed; }
  .middle { border-radius: 50%; padding: 0; font-variant-numeric: tabular-nums; font-weight: 700; }
  .node.forward { border: 2.5px solid var(--ink-sea); color: var(--ink-sea-text); }
  .node.backward { border: 2.5px solid var(--ink-red); color: var(--ink-red-text); }
  .slope {
    padding: 0 0.3rem;
    border-radius: var(--radius-sm);
    background: var(--demo-stage);
    font-variant-numeric: tabular-nums;
    font-size: 0.9375rem;
  }
  .low strong { min-height: 1.3em; }
  strong, .value { font-variant-numeric: tabular-nums; }
  .value { color: var(--site-fg); }

  .slopes {
    display: grid;
    grid-template-columns: auto repeat(var(--columns), minmax(0, 3.25rem));
    place-items: center;
    place-content: center;
    gap: 4px;
  }
  .slopes b {
    display: grid;
    place-items: center;
    width: 100%;
    min-height: 2.4rem;
    border-radius: var(--radius-md);
    background: var(--site-surface);
    box-shadow: inset 0 0 0 1px var(--input-border);
    font-variant-numeric: tabular-nums;
  }
  .slopes b.forward { color: var(--ink-sea-text); box-shadow: inset 0 0 0 2px var(--ink-sea); }
  .slopes b.backward { color: var(--ink-red-text); box-shadow: inset 0 0 0 2px var(--ink-red); }

  .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1.5rem; min-height: 2.75rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .pill {
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
  }
  .pill:hover:enabled { border-color: var(--river); }
  .pill:disabled { border-color: var(--site-border); color: var(--site-fg-muted); }

  @media (prefers-reduced-motion: no-preference) {
    .wire { transition: stroke var(--motion-fast) var(--ease-out); }
    .wire.later { transition-delay: var(--motion-normal); }
  }
  @media (min-width: 640px) {
    .pair { grid-template-columns: 1.15fr 1fr; }
  }
</style>
