<script lang="ts">
  /**
   * A hill from above, and one straight walk across it from the side. The walk
   * freezes one input, so its side view is an ordinary curve, and the slope of
   * that curve is a partial derivative.
   */
  import { Coordinates, Line, Mafs, MovablePoint, Plot, Point, Tex, Text, type Vec2 } from 'svelte-mafs';
  import { GRID, HILL, HILL_LINES, HILL_NUMBERS, MAP, edgeMarks, heightAt, slopesAt } from './height-map';
  import { clamp, fmt, tenths } from './row-vectors';

  interface Props {
    /**
     * walk   two walks through the same spot, one for each input
     * mixed  walk north, and watch what that does to the slope going east
     */
    show?: 'walk' | 'mixed';
  }
  const { show = 'walk' }: Props = $props();

  let x = $state(1);
  let y = $state(0);
  let walk = $state<'east' | 'north'>('east');

  /** Whether the dot goes east and west, and whether that's the walk we see from the side. */
  const goesEast = $derived(show === 'walk' && walk === 'east');
  const east = $derived(show === 'mixed' || walk === 'east');
  const color = $derived(east ? 'var(--ink-sea)' : 'var(--ink-red)');
  const height = $derived(heightAt(HILL, [x, y]));
  const slopes = $derived(slopesAt(HILL, [x, y]));

  // Along the walk: how far we are, how high the hill is at every point of it, and how steep it is here.
  const at = $derived(east ? x : y);
  const side = $derived((t: number) => heightAt(HILL, east ? [t, y] : [x, t]));
  const slope = $derived(slopes[east ? 0 : 1]);

  const { x: across, y: up } = MAP.viewBox;
  const onWalk = ([px, py]: Vec2): Vec2 => (goesEast ? [clamp(tenths(px), -1.8, 1.8), y] : [x, clamp(tenths(py), -1, 1)]);
</script>

<div class="widget">
  {#if show === 'mixed'}
    <p class="try">Now walk north and south. What happens to the slope going east?</p>
  {:else}
    <p class="try">Slide the dot along its line. Then turn, and walk the other way from the same spot.</p>
    <div class="chips" role="group" aria-label="Which way to walk">
      <button type="button" aria-pressed={east} onclick={() => (walk = 'east')}>East or west</button>
      <button type="button" aria-pressed={!east} onclick={() => (walk = 'north')}>North or south</button>
    </div>
  {/if}

  <div class="stage map">
    <Mafs {...MAP} label="A hill seen from above">
      {#each HILL_LINES as { level, d, sun } (level)}<path {d} class="level" style:--sun="{sun}%" />{/each}
      <path d={GRID} class="grid" />
      {#if !goesEast}<Line.Segment point1={[x, up[0]]} point2={[x, up[1]]} color="var(--ink-red)" weight={2.5} />{/if}
      {#if east}<Line.Segment point1={[across[0], y]} point2={[across[1], y]} color="var(--ink-sea)" weight={2.5} />{/if}
      {#each edgeMarks('x', 'y') as { at, latex } (at)}<Text x={at[0]} y={at[1]} {latex} size={14} />{/each}
      {#each HILL_NUMBERS as { at, latex } (latex)}<Text x={at[0]} y={at[1]} {latex} size={14} color="var(--ink-sun-text)" />{/each}
      <MovablePoint bind:x bind:y constrain={onWalk} color="var(--ink-orange)" label="Where you are on the hill" />
    </Mafs>
  </div>

  <div>
    <p class="ends"><span>{east ? 'west' : 'south'}</span><span>side view, with <Tex math={east ? 'y' : 'x'} /> frozen at {fmt(east ? y : x)}</span><span>{east ? 'east' : 'north'}</span></p>
    <div class="stage side">
      <Mafs width={MAP.width} height={230} viewBox={{ x: across, y: [-4.6, 5] }} preserveAspectRatio={false} label="The same walk from the side">
        <Coordinates.Cartesian xAxis={false} yAxis={false} />
        <Plot.OfX y={side} domain={east ? across : up} {color} weight={2.5} />
        <Line.ThroughPoints point1={[at, height]} point2={[at + 1, height + slope]} color="var(--ink-orange)" weight={2} />
        <Coordinates.Cartesian grid={false} />
        <Point x={at} y={height} color="var(--ink-orange)" />
      </Mafs>
    </div>
  </div>

  <div class="slopes" aria-live="polite">
    <p>Slope going east <strong class="sea">{fmt(slopes[0], 2)}</strong></p>
    {#if show === 'walk'}<p>Slope going north <strong class="red">{fmt(slopes[1], 2)}</strong></p>{/if}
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
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }

  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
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

  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  .grid, .level { vector-effect: non-scaling-stroke; }
  .grid { fill: none; stroke: var(--mafs-grid-color); stroke-width: 1; }
  .level {
    fill: color-mix(in srgb, var(--ink-sun) var(--sun), var(--demo-stage));
    stroke: color-mix(in srgb, var(--ink-sun-text) 55%, transparent);
    stroke-width: 1.25;
  }
  /* Numbers sit on top of the lines, so each one brings its own background. */
  .map :global(.mafs-label) {
    padding: 0 0.2em;
    border-radius: 3px;
    background: color-mix(in srgb, var(--demo-stage) 75%, transparent);
  }

  .ends {
    display: flex;
    justify-content: space-between;
    gap: 0.6rem;
    margin-bottom: 0.3rem;
    text-align: center;
    font-size: 0.9rem;
    font-variant-numeric: tabular-nums;
    color: var(--site-fg-muted);
  }
  .slopes { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem 1.5rem; }
  .slopes p { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 0.6rem; }
  strong { font-family: var(--font-mono); font-size: 1.4rem; font-variant-numeric: tabular-nums; }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }
  @media (max-width: 640px) {
    .side :global(svg) { height: 150px; }
    .slopes { font-size: 0.9375rem; }
  }
</style>
