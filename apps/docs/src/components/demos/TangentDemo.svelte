<script lang="ts">
  /**
   * A dot on a path and the way it is heading. On the wave that is the tangent
   * line and its slope. On the unit circle it is an arrow, and the arrow's two
   * legs are the slopes of sine and cosine.
   */
  import { untrack } from 'svelte';
  import { Circle, Coordinates, Line, Mafs, MovablePoint, Plot, Tex, Text, Vector, type Vec2 } from 'svelte-mafs';

  interface Props {
    path?: 'wave' | 'circle';
  }
  const { path = 'wave' }: Props = $props();

  const QUARTER = Math.PI / 2;
  /** Lands exactly on the tops, the bottoms and the crossings when it comes near one. */
  const snap = (t: number) => {
    const nearest = Math.round(t / QUARTER) * QUARTER;
    return Math.abs(t - nearest) < 0.045 ? nearest : t;
  };

  const onWave = ([px]: Vec2): Vec2 => {
    const x = snap(Math.min(3.7, Math.max(-2.5, px)));
    return [x, Math.sin(x)];
  };
  const onCircle = ([px, py]: Vec2): Vec2 => {
    const t = snap(Math.atan2(py, px));
    return [Math.cos(t), Math.sin(t)];
  };

  let [x, y] = $state(untrack((): Vec2 => (path === 'wave' ? [0.6, Math.sin(0.6)] : [Math.cos(0.7), Math.sin(0.7)])));
  const slope = $derived(Math.cos(x));

  const fmt = (n: number) => (Math.abs(n) < 0.005 ? 0 : n).toFixed(2).replace('-', '−');
</script>

{#snippet axis(from: Vec2, to: Vec2)}
  <Line.Segment point1={from} point2={to} color="var(--mafs-fg)" weight={1} />
{/snippet}

{#if path === 'wave'}
  <div class="widget">
    <div class="panel row">
      <p class="try">Drag the dot. Find a spot where the slope is 0, then find the steepest climb.</p>
      <p class="slope" aria-live="polite"><span>slope</span> {fmt(slope)}</p>
    </div>
    <div class="stage">
      <Mafs
        width={578}
        height={323}
        viewBox={{ x: [-2.8, 4], y: [-1.9, 1.9] }}
        preserveAspectRatio={false}
        label="A sine wave with a tangent line at a dot"
      >
        <Coordinates.Cartesian xAxis={false} yAxis={false} />
        <Plot.OfX y={Math.sin} color="var(--ink-sea)" weight={2.5} />
        <Line.ThroughPoints point1={[x, y]} point2={[x + 1, y + slope]} color="var(--ink-orange)" weight={2.5} />
        {@render axis([-2.8, 0], [4, 0])}
        {@render axis([0, -1.9], [0, 1.9])}
        {#each [-2, -1, 1, 2, 3] as at (at)}<Text x={at} y={-0.27} latex={String(at)} size={14} />{/each}
        <!-- Heights sit clear of their own lines, because the tangent lies along one at a top or a bottom. -->
        <Text x={-0.17} y={1.22} latex="1" size={14} />
        <Text x={-0.27} y={-1.22} latex="-1" size={14} />
        <MovablePoint bind:x bind:y constrain={onWave} color="var(--ink-orange)" label="Dot on the wave" />
      </Mafs>
    </div>
  </div>
{:else}
  <div class="widget beside">
    <div class="panel">
      <p class="try">Drag the point around the circle. The arrow is the way it's heading. Lines of the same color are the same length.</p>
      <table>
        <thead><tr><td></td><th scope="col">value</th><th scope="col">slope</th></tr></thead>
        <tbody>
          <tr><th scope="row"><Tex math="\sin t" /></th><td class="sea">{fmt(y)}</td><td class="red">{fmt(x)}</td></tr>
          <tr><th scope="row"><Tex math="\cos t" /></th><td class="red">{fmt(x)}</td><td class="sea">{fmt(-y)}</td></tr>
        </tbody>
      </table>
    </div>
    <div class="stage">
      <Mafs width={400} height={400} viewBox={{ x: [-1.65, 1.65], y: [-1.65, 1.65] }} label="A point on the unit circle and the arrow it moves along">
        {@render axis([-1.65, 0], [1.65, 0])}
        {@render axis([0, -1.65], [0, 1.65])}
        <Circle center={[0, 0]} radius={1} color="var(--site-fg-muted)" weight={1.5} fillOpacity={0} />
        <Line.Segment point1={[0, 0]} point2={[x, 0]} color="var(--ink-red)" weight={4} />
        <Line.Segment point1={[x, 0]} point2={[x, y]} color="var(--ink-sea)" weight={4} />
        <Line.Segment point1={[x, y]} point2={[x - y, y]} color="var(--ink-sea)" weight={4} />
        <Line.Segment point1={[x - y, y]} point2={[x - y, y + x]} color="var(--ink-red)" weight={4} />
        <Vector tail={[x, y]} tip={[x - y, y + x]} color="var(--ink-orange)" weight={2.5} />
        <MovablePoint bind:x bind:y constrain={onCircle} color="var(--ink-orange)" label="Point on the circle" />
      </Mafs>
    </div>
  </div>
{/if}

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

  .try { margin: 0; font-weight: 600; }
  .row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.25rem 1.5rem; }
  .row .try { flex: 1 1 16rem; }
  .slope {
    margin: 0;
    min-width: 8.5rem;
    font-size: 1.75rem;
    font-weight: 700;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
    color: var(--ink-orange-text);
  }
  .slope span { font-size: 0.9375rem; font-weight: 400; color: var(--site-fg-muted); }

  table { display: table; width: 100%; margin: 0.75rem 0 0; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th, td { padding: 0.35rem 0; border: 0; text-align: right; font-weight: 400; }
  thead th { font-size: 0.875rem; color: var(--site-fg-muted); }
  tbody tr { border-top: 1px solid var(--site-border); }
  tbody th { text-align: left; }
  tbody td { font-size: 1.25rem; font-weight: 700; }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }

  @media (min-width: 700px) {
    .beside { grid-template-columns: 1.3fr 1fr; align-items: center; gap: 1.5rem; }
    .beside .stage { order: -1; }
  }
</style>
