<script lang="ts">
  /**
   * A curve, a point P that stays put, and a line through P. The learner drags
   * Q along the curve and reads the slope of the line PQ. With `guess` there is
   * no Q, and they tilt the line by eye.
   */
  import { untrack } from 'svelte';
  import { Coordinates, Line, Mafs, MovablePoint, Plot, Point, Tex, Text, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';

  interface Props {
    curve?: 'square' | 'cubic';
    /** Only P and a line to tilt, for before anyone has said "secant". */
    guess?: boolean;
    /** Mark the first time Q lands on P. */
    celebrateOnZero?: boolean;
  }
  const { curve = 'square', guess = false, celebrateOnZero = false }: Props = $props();

  interface Curve {
    math: string;
    /** Where to write it, clear of the curve and the axes. */
    mathAt: Vec2;
    f: (x: number) => number;
    /** Where P is, and where Q starts. */
    p: number;
    q: number;
    /** How far Q can go. */
    reach: Vec2;
    x: Vec2;
    y: Vec2;
  }
  const W = 440;
  const H = 500;
  const CURVES: Record<'square' | 'cubic', Curve> = {
    // One unit is 100px both ways, so a slope looks as steep as it is.
    square: { math: 'y = x^2', mathAt: [-0.85, 4.1], f: (x) => x * x, p: 1, q: 2, reach: [0.5, 2.05], x: [-1.35, 3.05], y: [-0.6, 4.4] },
    cubic: { math: 'y = x^3', mathAt: [0.5, 22.5], f: (x) => x ** 3, p: 2, q: 2.6, reach: [1.2, 2.8], x: [-0.6, 3.2], y: [-2, 24] },
  };

  const c = $derived(CURVES[curve]);
  const pAt = $derived<Vec2>([c.p, c.f(c.p)]);

  // The one thing that moves: Q on the curve, or the free end of the tilting line.
  let [x, y] = $state(untrack((): Vec2 => (guess ? [c.p + 1, pAt[1] + 0.8] : [c.q, c.f(c.q)])));

  const run = $derived(x - pAt[0]);
  const rise = $derived(y - pAt[1]);
  const met = $derived(run === 0);

  function follow([px, py]: Vec2): Vec2 {
    if (guess) return [c.p + 1, Math.min(pAt[1] + 3.3, Math.max(pAt[1] - 0.5, py))];
    const at = Math.min(c.reach[1], Math.max(c.reach[0], px));
    // Easy to land on P with a thumb, and an arrow key still gets away again.
    if (Math.abs(at - c.p) < 0.045) return pAt;
    return [at, c.f(at)];
  }

  // Chart units per px, for placing labels.
  const ux = $derived((c.x[1] - c.x[0]) / W);
  const uy = $derived((c.y[1] - c.y[0]) / H);
  /** Which side of P the triangle is on. Every name goes on the outside of it. */
  const side = $derived(run < 0 ? -1 : 1);

  const fmt = (n: number) => (Math.abs(n) < 0.005 ? 0 : n).toFixed(2).replace('-', '−');

  let stage: HTMLDivElement;
  let celebrated = false;
  $effect(() => {
    if (!celebrateOnZero || celebrated || !met) return;
    celebrated = true;
    celebrateCorrect(stage);
  });
</script>

<div class="widget">
  <div class="panel">
    {#if guess}
      <p class="try">Tilt the orange line until it runs along the curve at <Tex math="P" />.</p>
      <dl aria-live="polite">
        <div class="slope"><dt>slope of your line</dt><dd>{fmt(rise)}</dd></div>
      </dl>
    {:else}
      <p class="try">Drag <Tex math="Q" /> down to <Tex math="P" />. Then come at it from the other side.</p>
      <dl>
        <div><dt>rise</dt><dd>{fmt(rise)}</dd></div>
        <div><dt>run, <Tex math="h" /></dt><dd>{fmt(run)}</dd></div>
        <div class="slope" aria-live="polite"><dt>slope</dt><dd>{met ? '0 ÷ 0' : fmt(rise / run)}</dd></div>
      </dl>
      <p class="note">{met ? "One point can't make a line." : 'Slope is rise ÷ run.'}</p>
    {/if}
  </div>

  <div class="stage" bind:this={stage}>
    <Mafs
      width={W}
      height={H}
      viewBox={{ x: c.x, y: c.y }}
      preserveAspectRatio={false}
      label={guess ? 'A curve, a point P on it, and a line through P' : 'A curve, two points P and Q on it, and the line through them'}
    >
      <Coordinates.Cartesian xAxis={false} yAxis={false} />
      <Plot.OfX y={c.f} color="var(--ink-sea)" weight={2.5} />
      <Text x={c.mathAt[0]} y={c.mathAt[1]} latex={c.math} size={16} color="var(--ink-sea-text)" />

      {#if !met}
        {#if !guess}
          <Line.Segment point1={pAt} point2={[x, pAt[1]]} color="var(--site-fg-muted)" weight={1.5} svg={{ 'stroke-dasharray': '4 4' }} />
          <Line.Segment point1={[x, pAt[1]]} point2={[x, y]} color="var(--site-fg-muted)" weight={1.5} svg={{ 'stroke-dasharray': '4 4' }} />
          {#if Math.abs(run) > 40 * ux}
            <Text x={pAt[0] + run / 2} y={pAt[1] - side * 16 * uy} latex="h" />
          {/if}
          {#if Math.abs(rise) > 40 * uy}
            <Text x={x + side * 26 * ux} y={pAt[1] + rise / 2} latex={'\\text{rise}'} />
          {/if}
        {/if}
        <Line.ThroughPoints point1={pAt} point2={[x, y]} color="var(--ink-orange)" weight={2.5} />
      {/if}

      <!-- After the curves, so the halo around each number keeps it readable. -->
      <Coordinates.Cartesian grid={false} />
      <Point x={pAt[0]} y={pAt[1]} color="var(--ink-sea)" />
      <Text x={pAt[0] - side * 22 * ux} y={pAt[1] + side * 14 * uy} latex="P" size={16} />
      {#if !guess}<Text x={x + 28 * ux} y={y} latex="Q" size={16} color="var(--ink-orange-text)" />{/if}
      <MovablePoint
        bind:x
        bind:y
        constrain={follow}
        step={0.05}
        color="var(--ink-orange)"
        label={guess ? 'Tilt of the line' : 'Q, on the curve'}
      />
    </Mafs>
  </div>
</div>

<style>
  .widget {
    display: grid;
    gap: 1rem;
    padding: clamp(0.9rem, 3vw, 1.25rem);
    background: var(--demo-card);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    box-shadow: var(--shadow-card);
    font-size: 1rem;
    line-height: 1.5;
  }
  .stage {
    overflow: hidden;
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
    user-select: none;
    -webkit-user-select: none;
  }
  .stage :global(svg) { width: 100%; height: auto; }

  .try { margin: 0 0 0.75rem; font-weight: 600; }
  dl {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 0.25rem 1.75rem;
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
  dt { font-size: 0.875rem; color: var(--site-fg-muted); }
  dd { margin: 0; font-size: 1.125rem; font-weight: 600; white-space: nowrap; }
  .slope dd { font-size: 1.75rem; line-height: 1.2; font-weight: 700; color: var(--ink-orange-text); }
  .note { margin: 0.5rem 0 0; font-size: 0.875rem; color: var(--site-fg-muted); }

  @media (min-width: 700px) {
    .widget { grid-template-columns: 1.4fr 1fr; align-items: center; gap: 1.5rem; }
    .stage { order: -1; }
    dl { display: grid; gap: 0.5rem; }
    dl > div:not(.slope) { display: flex; justify-content: space-between; align-items: baseline; }
    dt { font-size: 0.9375rem; }
    .slope { padding-top: 0.5rem; border-top: 1px solid var(--site-border); }
    .slope dd { font-size: 2.25rem; }
  }
</style>
