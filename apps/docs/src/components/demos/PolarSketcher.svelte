<script lang="ts">
  /**
   * Polar coordinates: a distance and an angle.
   *   point  one point and both of its addresses
   *   curve  a rule for the distance, r = 1 + cos(kθ), as a shape and as a wave
   */
  import { untrack } from 'svelte';
  import { Circle, Line, Mafs, MovablePoint, Plot, Point, Tex, Text, type Constraint } from 'svelte-mafs';
  import { term } from './algebra';
  import { catchOn, follow, onCircle, piTex, TAU } from './angles';
  import { fmt } from './row-vectors';

  type Show = 'point' | 'curve';
  const { show = 'point' }: { show?: Show } = $props();
  const { PI } = Math;

  let theta = $state(untrack(() => (show === 'curve' ? 2.2 : 1)));

  // --- point
  const HALVES = [0, 0.5, 1, 1.5, 2, 2.5, 3];
  /** Every 15°, once around. */
  const SPOKES = Array.from({ length: 25 }, (_, n) => (n * TAU) / 24);
  let r = $state(2);
  const [x, y] = $derived(onCircle(theta, r));
  /** Catches on the rings and the spokes, so a drag along one of them changes one number and not both. */
  const place: Constraint = ([px, py]) => {
    r = Math.min(3, catchOn(Math.hypot(px, py), HALVES, 0.08));
    theta = catchOn((Math.atan2(py, px) + TAU) % TAU, SPOKES, 0.04) % TAU;
    return onCircle(theta, r);
  };

  // --- curve. The dial is outside the shape, because in the middle a point has no angle.
  const DIAL = 2.4;
  let k = $state(3);
  const distance = (angle: number) => 1 + Math.cos(k * angle);
  const spot = $derived(onCircle(theta, distance(theta)));
  const turnDial: Constraint = (p) => {
    theta = follow(theta, p);
    return onCircle(theta, DIAL);
  };
</script>

<div class="widget">
  <p class="try">
    {#if show === 'point'}
      Move the point so that only its distance changes. Then so that only its angle changes.
    {:else}
      Change <Tex math="k" />. What does it count in the shape, and what does it count in the wave?
    {/if}
  </p>

  <div class="body">
    {#if show === 'point'}
      <div class="stage">
        <Mafs width={400} height={400} viewBox={{ x: [-3.4, 3.4], y: [-3.4, 3.4] }} label="A point on a grid of rings and spokes">
          {#each [1, 2, 3] as ring (ring)}
            <Circle center={[0, 0]} radius={ring} color="var(--mafs-grid-color)" weight={1.5} />
          {/each}
          {#each SPOKES.slice(0, 12) as spoke, i (i)}
            {#if i % 2 === 0}
              <Line.Segment point1={onCircle(spoke, -3)} point2={onCircle(spoke, 3)} color="var(--mafs-grid-color)" weight={1.5} />
            {/if}
          {/each}
          <Line.Segment point1={[0, 0]} point2={[x, 0]} color="var(--ink-sea)" weight={5} />
          <Line.Segment point1={[x, 0]} point2={[x, y]} color="var(--ink-red)" weight={5} />
          <Plot.Parametric xy={(t) => onCircle(t, Math.min(0.6, r))} t={[0, theta]} color="var(--ink-orange)" weight={3} />
          <Line.Segment point1={[0, 0]} point2={[x, y]} color="var(--ink-teal)" weight={5} />
          <MovablePoint {x} {y} constrain={place} step={0.3} color="var(--ink-orange)" label="Point" />
        </Mafs>
      </div>
      <dl>
        <dt class="sea"><i></i>across</dt><dd>{fmt(x, 2)}</dd>
        <dt class="red"><i></i>up</dt><dd>{fmt(y, 2)}</dd>
        <dt class="teal second"><i></i>distance</dt><dd class="second">{fmt(r, 2)}</dd>
        <dt class="orange"><i></i>angle</dt><dd>{r === 0 ? 'any' : fmt(theta, 2)}</dd>
      </dl>
    {:else}
      <div class="stage">
        <Mafs width={400} height={400} viewBox={{ x: [-2.75, 2.75], y: [-2.75, 2.75] }} label="The shape that the rule draws around the middle">
          {#each [1, 2] as ring (ring)}
            <Circle center={[0, 0]} radius={ring} color="var(--mafs-grid-color)" weight={1.5} />
          {/each}
          <Circle center={[0, 0]} radius={DIAL} color="var(--site-fg-muted)" weight={1.5} />
          <Line.Segment point1={[0, 0]} point2={onCircle(theta, DIAL)} color="var(--site-fg-muted)" weight={1.5} svg={{ 'stroke-dasharray': '4 5' }} />
          <Plot.Parametric xy={(t) => onCircle(t, distance(t))} t={[0, TAU]} color="var(--ink-orange)" weight={3} />
          <Line.Segment point1={[0, 0]} point2={spot} color="var(--ink-teal)" weight={5} />
          <Point x={spot[0]} y={spot[1]} color="var(--ink-teal)" />
          <MovablePoint x={DIAL * Math.cos(theta)} y={DIAL * Math.sin(theta)} constrain={turnDial} color="var(--ink-orange)" label="Angle" />
        </Mafs>
      </div>
      <div class="side">
        <label>
          <span><Tex math={`r = 1 + \\cos(${term(String(k), '\\theta')})`} /></span>
          <input type="range" min="1" max="6" step="1" bind:value={k} aria-label="k" />
        </label>
        <div class="stage">
          <Mafs width={300} height={190} viewBox={{ x: [-0.35, TAU + 0.35], y: [-0.55, 2.35] }} preserveAspectRatio={false} label="The same distance as a wave, once around">
            {#each [0, 1, 2] as n (n)}
              <Line.Segment point1={[n * PI, 0]} point2={[n * PI, 2.2]} color="var(--mafs-grid-color)" weight={1} />
              <Text x={n * PI} y={-0.3} latex={piTex(n * PI)} size={14} />
            {/each}
            <Line.Segment point1={[-0.35, 0]} point2={[TAU + 0.35, 0]} color="var(--mafs-line-color)" weight={1} />
            <Plot.OfX y={distance} domain={[0, TAU]} color="var(--ink-orange)" weight={3} />
            <Line.Segment point1={[theta, 0]} point2={[theta, distance(theta)]} color="var(--ink-teal)" weight={5} />
            <Point x={theta} y={distance(theta)} color="var(--ink-teal)" />
          </Mafs>
        </div>
        <p class="now"><span class="orange">angle <b>{fmt(theta, 2)}</b></span> <span class="teal">distance <b>{fmt(distance(theta), 2)}</b></span></p>
      </div>
    {/if}
  </div>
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
  .body { display: grid; gap: 0.9rem 1.75rem; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }

  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    align-items: baseline;
    gap: 0.45rem 1.25rem;
  }
  dt { white-space: nowrap; }
  i {
    display: inline-block;
    width: 14px;
    height: 4px;
    margin-right: 0.5rem;
    border-radius: 2px;
    background: currentColor;
    vertical-align: middle;
  }
  dd { font-size: 1.25rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  .second { padding-top: 0.75rem; }

  .side { display: grid; gap: 0.9rem; min-width: 0; }
  label { display: grid; gap: 0.25rem; font-size: 1.15rem; }
  input { width: 100%; }
  .now { display: flex; flex-wrap: wrap; gap: 0.25rem 1.5rem; font-variant-numeric: tabular-nums; }
  b { color: var(--site-fg); font-size: 1.25rem; font-weight: 600; }

  .orange { color: var(--ink-orange-text); }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }
  .teal { color: var(--ink-teal-text); }

  @media (min-width: 640px) {
    .body { grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); align-items: center; }
  }
</style>
