<script lang="ts">
  /**
   * A curve on top, its slope underneath, and one x for both. Dragging the
   * point leaves behind every slope it has been through. That trace is f'.
   */
  import { untrack } from 'svelte';
  import { Coordinates, Line, Mafs, MovablePoint, Plot, Point, Tex, Text, type Vec2 } from 'svelte-mafs';
  import { speak } from '../../lib/speak';

  type Name = 'square' | 'sine' | 'corner' | 'root';
  interface Props {
    /** The curves on offer. The first one shows. */
    fns?: Name[];
  }
  const { fns = ['square', 'sine', 'corner', 'root'] }: Props = $props();

  /** A number beside an axis, put by hand where no curve, tangent or dashed line comes to rest. */
  type Mark = [x: number, y: number, math: string];
  interface Curve {
    math: string;
    f: (x: number) => number;
    slope: (x: number) => number;
    /** The point goes from -reach to reach. */
    reach: number;
    y: Vec2;
    slopeY: Vec2;
    marks: Mark[];
    slopeMarks: Mark[];
    /** x settles on multiples of this when it comes close. */
    settle: number;
    /** One arrow key press. */
    step: number;
    /** Why there is no slope at 0, for a curve without one. */
    noSlope?: string;
  }
  const CURVES: Record<Name, Curve> = {
    square: {
      math: 'x^2',
      f: (x) => x * x,
      slope: (x) => 2 * x,
      reach: 2,
      y: [-0.7, 4.6],
      slopeY: [-4.9, 4.9],
      marks: [[-1.16, -0.4, '-1'], [1.1, -0.4, '1'], [-0.14, 2, '2'], [-0.14, 4, '4']],
      slopeMarks: [[-0.14, 4, '4'], [-0.14, 2, '2'], [-0.21, -2, '-2'], [-0.21, -4, '-4']],
      settle: 1,
      step: 0.1,
    },
    sine: {
      math: '\\sin x',
      f: Math.sin,
      slope: Math.cos,
      reach: 2 * Math.PI,
      y: [-1.5, 1.5],
      slopeY: [-1.5, 1.5],
      marks: [[-0.35, 1.2, '1'], [-0.56, -1.2, '-1'], [Math.PI - 0.42, -0.22, '\\pi'], [-Math.PI - 0.58, -0.22, '-\\pi']],
      slopeMarks: [[-0.35, 1.2, '1'], [-0.56, -1.2, '-1']],
      settle: Math.PI / 2,
      step: 0.2,
    },
    corner: {
      math: '|x|',
      f: Math.abs,
      slope: Math.sign,
      reach: 2,
      y: [-0.5, 2.5],
      slopeY: [-1.7, 1.7],
      marks: [[-1.16, -0.23, '-1'], [1.1, -0.23, '1'], [-0.14, 1, '1'], [-0.14, 2, '2']],
      slopeMarks: [[-0.17, 1, '1'], [0.19, -1, '-1']],
      settle: 1,
      step: 0.1,
      noSlope: 'From the left the slope is −1. From the right it is 1. No single number is both.',
    },
    root: {
      math: '\\sqrt[3]{x}',
      f: Math.cbrt,
      slope: (x) => 1 / (3 * Math.cbrt(x) ** 2),
      reach: 2,
      y: [-1.9, 1.9],
      slopeY: [-0.8, 4],
      marks: [[-1.16, -0.3, '-1'], [1.1, -0.3, '1'], [-0.14, 1.06, '1'], [0.21, -1.06, '-1']],
      slopeMarks: [[-0.4, 1, '1'], [-0.4, 2, '2'], [-0.4, 3, '3']],
      settle: 1,
      step: 0.1,
      noSlope: 'The curve stands straight up here, and a vertical line has no slope.',
    },
  };

  let name = $state(untrack(() => fns[0]));
  const c = $derived(CURVES[name]);
  let x = $state(untrack(() => -CURVES[name].reach));
  /** The trace runs from the left end to here. */
  let furthest = $state(untrack(() => x));

  const missing = $derived(c.noSlope !== undefined && x === 0);
  const slope = $derived(c.slope(x));
  const view = $derived<Vec2>([-1.12 * c.reach, 1.12 * c.reach]);

  // A curve with no slope at 0 gets its trace in two pieces.
  const EDGE = 0.001;
  const pieces = $derived<Vec2[]>(
    c.noSlope ? [[-c.reach, Math.min(furthest, -EDGE)], [EDGE, furthest]] : [[-c.reach, furthest]],
  );

  function pick(next: Name) {
    name = next;
    x = furthest = -c.reach;
  }

  function follow([px]: Vec2): Vec2 {
    let at = Math.min(c.reach, Math.max(-c.reach, px));
    const near = Math.round(at / c.settle) * c.settle;
    if (Math.abs(at - near) < 0.4 * c.step) at = near;
    return [at, c.f(at)];
  }

  function move(to: number) {
    x = to;
    furthest = Math.max(furthest, to);
  }

  const fmt = (n: number) => (Math.abs(n) < 0.005 ? 0 : n).toFixed(2).replace('-', '−');
</script>

<!-- From the point down to its slope, across the gap between the charts. -->
{#snippet guide(from: number, to: number)}
  <Line.Segment point1={[x, from]} point2={[x, to]} color="var(--site-fg-muted)" weight={1.5} svg={{ 'stroke-dasharray': '4 4' }} />
{/snippet}

{#snippet line(from: Vec2, to: Vec2, color = 'var(--mafs-fg)')}
  <Line.Segment point1={from} point2={to} {color} weight={1} />
{/snippet}

{#snippet grid(y: Vec2)}
  {#if name === 'sine'}
    <!-- Every quarter turn, where the wave is at 0, 1 or -1. -->
    {#each [-4, -3, -2, -1, 1, 2, 3, 4] as quarter (quarter)}
      {@render line([quarter * c.settle, y[0]], [quarter * c.settle, y[1]], 'var(--mafs-grid-color)')}
    {/each}
    {#each [-1, 1] as level (level)}
      {@render line([view[0], level], [view[1], level], 'var(--mafs-grid-color)')}
    {/each}
  {:else}
    <Coordinates.Cartesian xAxis={false} yAxis={false} />
  {/if}
{/snippet}

{#snippet axes(y: Vec2, marks: Mark[])}
  {@render line([view[0], 0], [view[1], 0])}
  {@render line([0, y[0]], [0, y[1]])}
  {#each marks as [atX, atY, math], i (i)}<Text x={atX} y={atY} latex={math} size={14} />{/each}
{/snippet}

{#snippet open(y: number)}
  <Point x={0} {y} color="var(--demo-stage)" svg={{ stroke: 'var(--ink-red)', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }} />
{/snippet}

<div class="widget">
  <p class="try">
    {#if c.noSlope}
      Drag the point across 0 and watch the slope as you cross.
    {:else}
      Drag the point from left to right. Its slope gets drawn underneath.
    {/if}
  </p>
  {#if fns.length > 1}
    <div class="picker" role="group" aria-label="Curve">
      {#each fns as fn (fn)}
        <button type="button" aria-pressed={name === fn} aria-label={speak(CURVES[fn].math)} onclick={() => pick(fn)}><Tex math={CURVES[fn].math} /></button>
      {/each}
    </div>
  {/if}

  <div>
    <p class="caption">
      <span>height, <Tex math={`f(x) = ${c.math}`} /></span>
      <span class="sea">f({fmt(x)}) = {fmt(c.f(x))}</span>
    </p>
    <div class="stage">
      <Mafs width={680} height={230} viewBox={{ x: view, y: c.y }} preserveAspectRatio={false} label="The curve, with its tangent line at the point">
        {@render grid(c.y)}
        {@render guide(c.f(x), c.y[0])}
        <Plot.OfX y={c.f} color="var(--ink-sea)" weight={2.5} />
        {#if !missing}
          <Line.ThroughPoints point1={[x, c.f(x)]} point2={[x + 1, c.f(x) + slope]} color="var(--ink-orange)" weight={2} />
        {:else if name === 'root'}
          <Line.ThroughPoints point1={[0, 0]} point2={[0, 1]} color="var(--ink-orange)" weight={2} />
        {/if}
        <!-- After the curves, so the halo around each number keeps it readable. -->
        {@render axes(c.y, c.marks)}
        <MovablePoint bind:x={() => x, move} y={c.f(x)} constrain={follow} step={c.step} color="var(--ink-orange)" label="Point on the curve" />
      </Mafs>
    </div>
  </div>

  <div>
    <p class="caption">
      <span>slope, <Tex math="f'(x)" /></span>
      <span class="red" aria-live="polite">{missing ? 'no slope here' : `f′(${fmt(x)}) = ${fmt(slope)}`}</span>
    </p>
    <div class="stage">
      <Mafs width={680} height={230} viewBox={{ x: view, y: c.slopeY }} preserveAspectRatio={false} label="The slope at every x the point has been to">
        {@render grid(c.slopeY)}
        {@render guide(c.slopeY[1], missing ? c.slopeY[0] : slope)}
        {#each pieces as [from, to] (from)}
          {#if from < to}<Plot.OfX y={c.slope} domain={[from, to]} color="var(--ink-red)" weight={2.5} />{/if}
        {/each}
        <!-- The chart above has the numbers for x. Here they would sit on the trace. -->
        {@render axes(c.slopeY, c.slopeMarks)}
        {#if name === 'corner'}
          {#if furthest >= 0}{@render open(-1)}{/if}
          {#if furthest > 0}{@render open(1)}{/if}
        {/if}
        {#if !missing}<Point {x} y={slope} color="var(--ink-red)" />{/if}
      </Mafs>
    </div>
    {#if c.noSlope}<p class="note">{missing ? c.noSlope : ''}</p>{/if}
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
  }
  p { margin: 0; }
  .try { font-weight: 600; }

  .picker { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  button {
    min-width: 4.5rem;
    padding: 0.4rem 1rem;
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
    font-variant-numeric: tabular-nums;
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
    .stage :global(svg) { height: 170px; }
    /* Small enough to stay on one line. If it wrapped, the chart would jump under your finger. */
    .caption { gap: 0 0.5rem; font-size: 0.875rem; }
  }

  /* Room for the sentence before it appears, so nothing moves when it does. */
  .note { min-height: 1.5em; margin-top: 0.5rem; }
  @media (max-width: 640px) {
    .note { min-height: 3em; }
  }
</style>
