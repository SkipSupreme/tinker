<script lang="ts">
  import { Coordinates, Line, Mafs, MovablePoint, Point, Tex, Text, Vector, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { CHART, apply, fmt, fmtRow, gridAlong, inChart, inverse, labelSpot, lineThrough, wideBar, type Matrix, type Segment } from './row-vectors';

  interface Props {
    /**
     * address  a dot that stays put while the grid under it changes
     * repeat   the same matrix over and over, read in its own basis
     */
    show?: 'address' | 'repeat';
  }
  let { show = 'address' }: Props = $props();

  // address
  const P: Vec2 = [3, 1];
  const b1 = $state({ x: 1, y: 0 });
  const b2 = $state({ x: 0, y: 1 });

  // repeat: this matrix doubles [2, 1] and halves [1, -1], so those two make its own basis.
  const A: Matrix = [[1.5, 0.5], [1, 1]];
  const OWN: Matrix = [[2, 1], [1, -1]];
  const start = $state({ x: 2, y: -1.4 });
  let presses = $state(0);
  const visible = ([x, y]: Vec2) => Math.abs(x) < 3.6 && Math.abs(y) < 2.2;
  /** One point for each press. It stops short when x has been dragged to where the next would leave the chart. */
  const trail = $derived.by(() => {
    const points: Vec2[] = [[start.x, start.y]];
    while (points.length <= presses) {
      const to = apply(points[points.length - 1], A);
      if (!visible(to)) break;
      points.push(to);
    }
    return points;
  });
  const hops = $derived(trail.slice(1).map((to, k): Segment => [trail[k], to]));
  const last = $derived(trail[hops.length]);
  /** Why there is no next press, if there isn't one. */
  const stop = $derived(!visible(apply(last, A)) ? 'The next stop is off the chart.' : hops.length > 5 ? 'Six is plenty.' : '');

  /** The two arrows the grid is made of. */
  const basis = $derived<Matrix>(show === 'repeat' ? OWN : [[b1.x, b1.y], [b2.x, b2.y]]);
  /** Null when the arrows share a line, because then they make no grid. */
  const translate = $derived.by(() => {
    const back = inverse(basis);
    return back && ((p: Vec2) => apply(p, back));
  });
  const dot = $derived(show === 'repeat' ? last : P);
  const address = $derived(translate?.(dot));
  /** repeat: where each stop on the trail is, counted along the two arrows. */
  const log = $derived(show === 'repeat' && translate ? trail.map(translate) : []);
  const corner = $derived<Vec2>(address ? [address[0] * basis[0][0], address[0] * basis[0][1]] : [0, 0]);

  const oneOfEach = $derived(show === 'address' && !!address && Math.hypot(address[0] - 1, address[1] - 1) < 1e-9);
  let solved = $state(false);
  let stage: HTMLDivElement;
  $effect(() => {
    if (!oneOfEach || solved) return;
    solved = true;
    celebrateCorrect(stage);
  });

  const lines = $derived<Segment[]>([lineThrough(basis[0]), lineThrough(basis[1]), [corner, dot], ...hops]);
  const spot1 = $derived(labelSpot(basis[0], lines));
  const spot2 = $derived(labelSpot(basis[1], [...lines, [spot1, spot1]]));
  const dotSpot = $derived(labelSpot(dot, [...lines, [spot1, spot1], [spot2, spot2]], { half: show === 'repeat' ? 0.15 : 0 }));
  const names = $derived(show === 'repeat' ? ['\\mathbf{v}_1', '\\mathbf{v}_2'] : ['\\mathbf{b}_1', '\\mathbf{b}_2']);
  const dotName = $derived(show === 'address' ? 'P' : `\\mathbf{x}${['', 'A'][hops.length] ?? `A^${hops.length}`}`);
</script>

<div class="widget">
  <p class="try">
    {#if show === 'address'}
      <Tex math="P" /> never moves. Drag the two arrows until its new address is [1, 1].
    {:else}
      Press Apply a few times and watch both numbers. Then drag <Tex math={'\\mathbf{x}'} /> and repeat.
    {/if}
  </p>

  <div class="stage" bind:this={stage}>
    <Mafs {...CHART} label="A grid made from two arrows">
      <Coordinates.Cartesian />
      <path {...gridAlong(basis[0], basis[1])} class="grid" stroke="var(--ink-sea)" />
      <path {...gridAlong(basis[1], basis[0])} class="grid" stroke="var(--ink-red)" />

      {#if address}
        <Line.Segment {...wideBar([0, 0], corner, 'var(--ink-sea)')} />
        <Line.Segment {...wideBar(corner, dot, 'var(--ink-red)')} />
      {/if}
      <Vector tail={[0, 0]} tip={basis[0]} color="var(--ink-sea)" weight={3} />
      <Vector tail={[0, 0]} tip={basis[1]} color="var(--ink-red)" weight={3} />

      {#if show === 'address'}
        <MovablePoint bind:x={b1.x} bind:y={b1.y} constrain={inChart} color="var(--ink-sea)" label="Basis arrow b1" />
        <MovablePoint bind:x={b2.x} bind:y={b2.y} constrain={inChart} color="var(--ink-red)" label="Basis arrow b2" />
      {:else}
        {#each hops as [from, to], k (k)}
          <Line.Segment point1={from} point2={to} color="var(--site-fg-muted)" weight={1.5} svg={{ 'stroke-dasharray': '4 4' }} />
          <Point x={to[0]} y={to[1]} color="var(--site-fg)" />
        {/each}
        <MovablePoint bind:x={start.x} bind:y={start.y} constrain={inChart} color="var(--ink-orange)" label="Starting point x" />
      {/if}
      {#if show === 'address'}<Point x={P[0]} y={P[1]} color="var(--site-fg)" />{/if}

      <Text x={spot1[0]} y={spot1[1]} latex={names[0]} color="var(--ink-sea-text)" size={18} />
      <Text x={spot2[0]} y={spot2[1]} latex={names[1]} color="var(--ink-red-text)" size={18} />
      <Text x={dotSpot[0]} y={dotSpot[1]} latex={dotName} size={18} />
    </Mafs>
  </div>

  {#if show === 'address'}
    <dl>
      <div><dt>Usual address of <Tex math="P" /></dt><dd>{fmtRow(P)}</dd></div>
      <div>
        <dt>New address of <Tex math="P" /></dt>
        <dd role="status">
          {#if address}<span class="sea">[{fmt(address[0], 2)},</span> <span class="red">{fmt(address[1], 2)}]</span>{:else}none{/if}
        </dd>
      </div>
    </dl>
    <p class="note">
      {#if !address}
        {basis.every(([x, y]) => x || y) ? 'Both arrows are on one line' : 'One of the arrows has no length'}. That makes no grid, so there is no address to read.
      {:else if oneOfEach}
        One of each. <Tex math="P" /> is the two arrows added together.
      {:else}
        Walk <span class="sea">{fmt(address[0], 2)}</span> of <Tex math={names[0]} /> and then <span class="red">{fmt(address[1], 2)}</span> of <Tex math={names[1]} /> to get there.
      {/if}
    </p>
  {:else}
    <div class="buttons">
      <button type="button" disabled={stop !== ''} onclick={() => (presses = hops.length + 1)}>Apply <Tex math="A" /></button>
      <button type="button" disabled={presses === 0} onclick={() => (presses = 0)}>start over</button>
      {#if stop}<span>{stop}</span>{/if}
    </div>
    <table>
      <thead>
        <tr><th scope="col">presses</th><th scope="col">along <Tex math={names[0]} /></th><th scope="col">along <Tex math={names[1]} /></th></tr>
      </thead>
      <tbody>
        {#each log as [along1, along2], k (k)}
          <tr><td>{k}</td><td class="sea">{fmt(along1, 2)}</td><td class="red">{fmt(along2, 2)}</td></tr>
        {/each}
      </tbody>
    </table>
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
  }
  p, dl, dd { margin: 0; }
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

  .sea { color: var(--ink-sea-text); font-weight: 600; }
  .red { color: var(--ink-red-text); font-weight: 600; }
  dl { display: grid; gap: 0.25rem; }
  dl div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1rem; }
  dd, table { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
  dd { font-weight: 600; }
  .note { min-height: 1.7em; font-variant-numeric: tabular-nums; }

  .buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  button {
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  button:hover:enabled { border-color: var(--river); }
  button:disabled { opacity: 0.5; cursor: default; }

  .widget table { display: table; width: 100%; max-width: 24rem; margin: 0; border-collapse: collapse; }
  .widget :is(th, td) { padding: 0.3rem 0.9rem 0.3rem 0; text-align: right; }
  th { font-family: var(--font-body); font-weight: 600; }
</style>
