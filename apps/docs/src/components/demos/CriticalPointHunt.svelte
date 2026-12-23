<script lang="ts">
  /**
   * A curve on top and its slope underneath. The learner drags a point and
   * finds every place where the slope is 0. With `second`, the chart
   * underneath is f'', and the line at the point becomes the arc that bends
   * the way the curve does.
   */
  import { Coordinates, Line, Mafs, MovablePoint, Plot, Point, Tex, Text, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { speak } from '../../lib/speak';

  interface Props {
    second?: boolean;
  }
  const { second = false }: Props = $props();

  type Name = 'cubic' | 'quartic' | 'shelf';
  interface Series {
    math: string;
    at: (x: number) => number;
    y: Vec2;
  }
  interface Curve {
    f: Series;
    slope: Series;
    bend: Series;
    /** The charts show x from -edge to edge, and the point goes from -reach to reach. */
    edge: number;
    reach: number;
    start: number;
    /** Every place with slope 0, and a clear spot for its name. */
    flats: { x: number; kind: 'top' | 'bottom' | 'neither'; label: Vec2 }[];
  }
  const CURVES: Record<Name, Curve> = {
    cubic: {
      f: { math: 'x^3 - 3x', at: (x) => x ** 3 - 3 * x, y: [-3, 3] },
      slope: { math: '3x^2 - 3', at: (x) => 3 * x * x - 3, y: [-4.5, 9] },
      bend: { math: '6x', at: (x) => 6 * x, y: [-13, 13] },
      edge: 2.1,
      reach: 1.9,
      start: -1.7,
      flats: [
        { x: -1, kind: 'top', label: [-1, 2.6] },
        { x: 1, kind: 'bottom', label: [0.45, -2.6] },
      ],
    },
    quartic: {
      f: { math: 'x^4 - 2x^2', at: (x) => x ** 4 - 2 * x * x, y: [-1.6, 1.2] },
      slope: { math: '4x^3 - 4x', at: (x) => 4 * x ** 3 - 4 * x, y: [-8.5, 8.5] },
      bend: { math: '12x^2 - 4', at: (x) => 12 * x * x - 4, y: [-10, 28] },
      edge: 1.9,
      reach: 1.5,
      start: -1.4,
      flats: [
        { x: -1, kind: 'bottom', label: [-0.5, -1.32] },
        { x: 0, kind: 'top', label: [0.2, 0.27] },
        { x: 1, kind: 'bottom', label: [0.5, -1.32] },
      ],
    },
    shelf: {
      f: { math: 'x^3', at: (x) => x ** 3, y: [-3.8, 3.8] },
      slope: { math: '3x^2', at: (x) => 3 * x * x, y: [-1.6, 7.5] },
      bend: { math: '6x', at: (x) => 6 * x, y: [-10.5, 10.5] },
      edge: 1.9,
      reach: 1.5,
      start: 1.2,
      flats: [{ x: 0, kind: 'neither', label: [0.45, 1] }],
    },
  };
  const NAMES = Object.keys(CURVES) as Name[];
  /** The size of the chart on top. */
  const [WIDTH, HEIGHT] = [680, 260];

  let name = $state<Name>('cubic');
  const c = $derived(CURVES[name]);
  let x = $state(CURVES.cubic.start);
  /** The flat spots found so far on each curve. */
  const found = $state<Record<Name, number[]>>({ cubic: [], quartic: [], shelf: [] });

  const y = $derived(c.f.at(x));
  const slope = $derived(c.slope.at(x));
  const bend = $derived(c.bend.at(x));
  const under = $derived(second ? c.bend : c.slope);
  const view = $derived<Vec2>([-c.edge, c.edge]);
  // The tangent, or the arc, keeps its length on screen. So in x it is short where the curve is steep.
  const perUnitX = $derived(WIDTH / (2 * c.edge));
  const perUnitY = $derived(HEIGHT / (c.f.y[1] - c.f.y[0]));
  const half = $derived((second ? 0.45 : 0.65) / Math.hypot(1, (slope * perUnitY) / perUnitX));

  let stage: HTMLDivElement;

  function pick(next: Name) {
    name = next;
    x = c.start;
  }

  function follow([px]: Vec2): Vec2 {
    const to = Math.min(c.reach, Math.max(-c.reach, px));
    const at = c.flats.find((flat) => Math.abs(flat.x - to) < 0.06)?.x ?? to;
    return [at, c.f.at(at)];
  }

  function move(to: number) {
    x = to;
    if (found[name].includes(to) || !c.flats.some((flat) => flat.x === to)) return;
    found[name].push(to);
    if (!second && found[name].length === c.flats.length) celebrateCorrect(stage);
  }

  const fmt = (n: number) => (Math.abs(n) < 0.005 ? 0 : n).toFixed(2).replace('-', '−');
</script>

<!-- From the point down to its slope, across the gap between the charts. -->
{#snippet guide(from: number, to: number)}
  <Line.Segment point1={[x, from]} point2={[x, to]} color="var(--site-fg-muted)" weight={1.5} svg={{ 'stroke-dasharray': '4 4' }} />
{/snippet}

<div class="widget">
  <p class="try">
    {#if second}
      Go to each flat spot. Is the orange arc a cup or a cap there?
    {:else}
      Drag the point and find every place where the slope is 0.
    {/if}
  </p>
  <div class="row">
    <div class="picker" role="group" aria-label="Curve">
      {#each NAMES as option (option)}
        <button type="button" aria-pressed={name === option} aria-label={speak(CURVES[option].f.math)} onclick={() => pick(option)}><Tex math={CURVES[option].f.math} /></button>
      {/each}
    </div>
    <p role="status">{found[name].length} of {c.flats.length} found</p>
  </div>

  <div>
    <p class="caption">
      <span>height, <Tex math={`f(x) = ${c.f.math}`} /></span>
      <span class="sea">f({fmt(x)}) = {fmt(y)}</span>
    </p>
    <div class="stage" bind:this={stage}>
      <Mafs width={WIDTH} height={HEIGHT} viewBox={{ x: view, y: c.f.y }} preserveAspectRatio={false} label={second ? 'The curve, and the arc that fits it at the point' : 'The curve, with its tangent line at the point'}>
        <Coordinates.Cartesian xAxis={false} yAxis={false} />
        {@render guide(y, c.f.y[0])}
        <Plot.OfX y={c.f.at} color="var(--ink-sea)" weight={2.5} />
        {#if second}
          <Plot.OfX y={(t) => y + slope * (t - x) + (bend / 2) * (t - x) ** 2} domain={[x - half, x + half]} color="var(--ink-orange)" weight={5} />
        {:else}
          <Line.Segment point1={[x - half, y - slope * half]} point2={[x + half, y + slope * half]} color="var(--ink-orange)" weight={3} />
        {/if}
        <!-- After the curves, so the halo around each number keeps it readable. -->
        <Coordinates.Cartesian grid={false} />
        {#each c.flats as flat (flat.x)}
          {#if found[name].includes(flat.x)}
            <Point x={flat.x} y={c.f.at(flat.x)} color="var(--ink-teal)" />
            <Text x={flat.label[0]} y={flat.label[1]} latex={`\\text{${flat.kind}}`} size={16} color="var(--ink-teal-text)" />
          {/if}
        {/each}
        <MovablePoint bind:x={() => x, move} {y} constrain={follow} color="var(--ink-orange)" label="Point on the curve" />
      </Mafs>
    </div>
  </div>

  <div>
    <p class="caption">
      <span>{second ? 'bend' : 'slope'}, <Tex math={`f${second ? "''" : "'"}(x) = ${under.math}`} /></span>
      <span class="red" aria-live="polite">f{second ? '″' : '′'}({fmt(x)}) = {fmt(under.at(x))}</span>
    </p>
    <div class="stage">
      <Mafs width={WIDTH} height={200} viewBox={{ x: view, y: under.y }} preserveAspectRatio={false} label={second ? 'The second derivative' : 'The slope at every x'}>
        <Coordinates.Cartesian xAxis={false} yAxis={false} />
        {@render guide(under.y[1], under.at(x))}
        <Plot.OfX y={under.at} color="var(--ink-red)" weight={2.5} />
        <!-- The chart above has the numbers for x. Here they would sit on the curve. -->
        <Line.Segment point1={[view[0], 0]} point2={[view[1], 0]} color="var(--mafs-fg)" weight={1} />
        <Coordinates.Cartesian grid={false} xAxis={false} />
        {#each c.flats as flat (flat.x)}
          {#if found[name].includes(flat.x)}<Point x={flat.x} y={under.at(flat.x)} color="var(--ink-teal)" />{/if}
        {/each}
        <Point {x} y={under.at(x)} color="var(--ink-red)" />
      </Mafs>
    </div>
  </div>
</div>

<style>
  .widget {
    display: grid;
    gap: 0.9rem;
    padding: clamp(0.9rem, 3vw, 1.25rem);
    background: var(--demo-card);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    box-shadow: var(--shadow-card);
    font-size: 1rem;
    line-height: 1.5;
    font-variant-numeric: tabular-nums;
  }
  p { margin: 0; }
  .try { font-weight: 600; }

  .row, .picker { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  .row { justify-content: space-between; }
  button {
    padding: 0.4rem 0.9rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    cursor: pointer;
  }
  button:hover { border-color: var(--river); }
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  .caption {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 0 1rem;
    margin-bottom: 0.35rem;
  }
  .sea, .red { font-weight: 700; }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }

  .stage {
    overflow: hidden;
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
    user-select: none;
    -webkit-user-select: none;
  }
  .stage :global(svg) { width: 100%; height: auto; }
  /* The chart draws to whatever size it is given, so a phone gets a taller one. */
  @media (max-width: 640px) {
    .stage :global(svg) { height: 180px; }
    /* Small enough to stay on one line. If it wrapped, the chart would jump under your finger. */
    .caption { gap: 0 0.5rem; font-size: 0.875rem; }
  }
</style>
