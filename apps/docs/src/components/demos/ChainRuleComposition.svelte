<script lang="ts">
  /**
   * Two machines wired together, x into u into y, as three number lines on one
   * scale. A nudge to x is an arrow on the top line. Each machine passes it on,
   * longer or shorter by its own slope, so the slopes multiply.
   */
  import { untrack } from 'svelte';
  import { Line, Mafs, MovablePoint, Point, Polygon, Tex, Text, type Vec2 } from 'svelte-mafs';

  interface Props {
    /** Slopes that never change, a slope that depends on u, or slopes that reach 0 and go negative. */
    pair?: 'lines' | 'square' | 'wave';
  }
  const { pair = 'square' }: Props = $props();

  interface Machine {
    math: string;
    f: (n: number) => number;
    slopeMath: string;
    slope: (n: number) => number;
  }
  interface Pair {
    inner: Machine;
    outer: Machine;
    /** Where x can go, and where it starts. */
    reach: Vec2;
    start: number;
    /** One arrow key press, and the values of x that a near miss lands on. */
    step: number;
    stops: number[];
    /** How long to draw the nudge on the top line. */
    nudge: number;
    /** The stretch of number line on show. */
    span: Vec2;
  }
  const PAIRS: Record<'lines' | 'square' | 'wave', Pair> = {
    lines: {
      inner: { math: 'u = 3x', f: (x) => 3 * x, slopeMath: '3', slope: () => 3 },
      outer: { math: 'y = u/2', f: (u) => u / 2, slopeMath: '1/2', slope: () => 0.5 },
      reach: [0, 1.6],
      start: 0.4,
      step: 0.1,
      stops: [],
      nudge: 0.3,
      span: [-0.3, 6],
    },
    square: {
      inner: { math: 'u = x/2', f: (x) => x / 2, slopeMath: '1/2', slope: () => 0.5 },
      outer: { math: 'y = u^2', f: (u) => u * u, slopeMath: '2u', slope: (u) => 2 * u },
      reach: [0, 4],
      start: 3,
      step: 0.2,
      stops: [0, 1, 2, 3, 4],
      nudge: 0.5,
      span: [-0.3, 5.2],
    },
    wave: {
      inner: { math: 'u = x^2', f: (x) => x * x, slopeMath: '2x', slope: (x) => 2 * x },
      outer: { math: 'y = \\sin u', f: Math.sin, slopeMath: '\\cos u', slope: Math.cos },
      // At the right end cos u is exactly -1.
      reach: [0, Math.sqrt(Math.PI)],
      start: 0.6,
      step: 0.05,
      stops: [0, Math.sqrt(Math.PI / 2)],
      nudge: 0.3,
      span: [-1.35, 4.5],
    },
  };
  const c = $derived(PAIRS[pair]);

  let x = $state(untrack(() => PAIRS[pair].start));
  const u = $derived(c.inner.f(x));
  const y = $derived(c.outer.f(u));

  /** How many times longer each machine makes a nudge, then both together. */
  const first = $derived(c.inner.slope(x));
  const second = $derived(c.outer.slope(u));
  const both = $derived(first * second);

  // Heights in the chart, in units of half the gap between two lines.
  const LINES = [4, 2, 0];
  const ARROWS = [4.42, 2.3, 0.3];
  const at = $derived([x, u, y]);
  const ends = $derived([x + c.nudge, u + c.nudge * first, y + c.nudge * both]);
  const INKS = ['var(--ink-orange)', 'var(--ink-sea)', 'var(--ink-red)'];

  /** An arrow whose head shrinks with it, so a short one is not drawn long. */
  function arrow(from: number, to: number, h: number): Vec2[] {
    const head = Math.min(Math.abs(to - from), 0.022 * (c.span[1] - c.span[0]));
    const neck = to - Math.sign(to - from) * head;
    return [[from, h - 0.035], [neck, h - 0.035], [neck, h - 0.12], [to, h], [neck, h + 0.12], [neck, h + 0.035], [from, h + 0.035]];
  }
  const beam = (k: number): Vec2[] => [[at[k], ARROWS[k]], [ends[k], ARROWS[k]], [ends[k + 1], ARROWS[k + 1]], [at[k + 1], ARROWS[k + 1]]];

  const ticks = $derived.by(() => {
    const list: number[] = [];
    for (let n = Math.ceil(c.span[0]); n < c.span[1]; n++) list.push(n);
    return list;
  });

  function follow([px]: Vec2): Vec2 {
    const to = Math.min(c.reach[1], Math.max(c.reach[0], px));
    return [c.stops.find((stop) => Math.abs(stop - to) < 0.04) ?? to, LINES[0]];
  }

  const fmt = (n: number) => (Math.abs(n) < 0.005 ? 0 : n).toFixed(2).replace('-', '−');
  /** Slopes that never change are written the way anyone would. */
  const times = (n: number) => (pair === 'lines' ? String(n) : fmt(n));
</script>

{#snippet value(math: string, n: number)}
  <p><Tex {math} /> <span>{fmt(n)}</span></p>
{/snippet}

{#snippet link(slope: number, math: string, ink: string)}
  <p><strong class={ink}>× {times(slope)}</strong> <small>slope <Tex {math} /></small></p>
{/snippet}

<div class="widget">
  <p class="try">
    {#if pair === 'lines'}
      Drag <Tex math="x" /> from end to end. Do the arrows ever change length?
    {:else if pair === 'square'}
      Drag <Tex math="x" /> and see which arrow changes length.
    {:else}
      Two places on the top line leave <Tex math="y" /> with no arrow at all. Find both.
    {/if}
  </p>

  <div class="chain">
    <div class="names">
      {@render value('x', x)}
      {@render link(first, c.inner.slopeMath, 'sea')}
      {@render value(c.inner.math, u)}
      {@render link(second, c.outer.slopeMath, 'red')}
      {@render value(c.outer.math, y)}
    </div>
    <div class="stage">
      <Mafs width={540} height={300} viewBox={{ x: c.span, y: [-0.7, 4.7] }} preserveAspectRatio={false} label="Number lines for x, u and y, with a nudge passed down from line to line">
        {#each ticks as n (n)}
          <Line.Segment point1={[n, LINES[2]]} point2={[n, LINES[0]]} color="var(--mafs-grid-color)" weight={1} />
          <Text x={n} y={-0.34} latex={String(n)} size={13} color="var(--site-fg-muted)" />
        {/each}
        {#each [1, 2] as k (k)}
          <Polygon points={beam(k - 1)} color="none" fillColor={INKS[k]} fillOpacity={0.18} />
        {/each}
        {#each LINES as h, k (k)}
          <Line.Segment point1={[c.span[0], h]} point2={[c.span[1], h]} color="var(--mafs-fg)" weight={1} />
          <Polygon points={arrow(at[k], ends[k], ARROWS[k])} color="none" fillColor={INKS[k]} fillOpacity={1} />
          {#if k > 0}<Point x={at[k]} y={h} color={INKS[k]} />{/if}
        {/each}
        <MovablePoint bind:x y={LINES[0]} constrain={follow} step={c.step} color="var(--ink-orange)" label="x, on the top line" />
      </Mafs>
    </div>
  </div>

  <div class="result" aria-live="polite">
    <p class="product"><span class="sea">{times(first)}</span> × <span class="red">{times(second)}</span> {pair === 'wave' ? '≈' : '='} {times(both)}</p>
    <p>
      {#if Math.abs(both) < 0.005}
        Nudge <Tex math="x" /> a little and <Tex math="y" /> stays put.
      {:else}
        <Tex math="y" /> moves {times(Math.abs(both))} times as far{#if both < 0}, backwards{:else}{' '}as <Tex math="x" />{/if}.
      {/if}
    </p>
  </div>
  <p class="note">The arrows are one tiny nudge, magnified.</p>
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
    line-height: 1.4;
    font-variant-numeric: tabular-nums;
  }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }

  .chain { --height: 300px; display: grid; grid-template-columns: 4.5rem 1fr; gap: 0.5rem; }
  /* Five rows that land on the three lines and the two gaps of the chart,
     which shows 5.4 units: 0.2 spare at each end and 1 for every row. */
  .names {
    display: grid;
    grid-template-rows: repeat(5, 1fr);
    height: var(--height);
    padding-block: calc(var(--height) * 0.2 / 5.4);
  }
  .names p { display: flex; flex-direction: column; justify-content: center; line-height: 1.3; }
  .names strong { font-size: 1.125rem; }
  small { font-size: 0.8125rem; color: var(--site-fg-muted); white-space: nowrap; }

  .stage {
    overflow: hidden;
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
    user-select: none;
    -webkit-user-select: none;
  }
  .stage :global(svg) { width: 100%; height: var(--height); }

  .result { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 1rem; }
  /* Small enough on a phone that the sentence never wraps and moves the page. */
  .result { font-size: 0.9375rem; }
  .product { font-size: 1.5rem; font-weight: 700; }
  .note { font-size: 0.875rem; color: var(--site-fg-muted); }

  @media (min-width: 640px) {
    .chain { grid-template-columns: 9.5rem 1fr; }
    .names p { flex-direction: row; justify-content: start; align-items: center; gap: 0.6rem; }
    .result { min-height: 2.2rem; font-size: 1rem; }
  }
</style>
