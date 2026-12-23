<script lang="ts">
  /**
   * The 64 rows the trained model added to say where a character stands, and
   * the random rows it started from. The line says how alike one row is with
   * every other, as the cosine between them.
   */
  import { Coordinates, Line, Mafs, MovablePoint, type Constraint } from 'svelte-mafs';
  import real from './attention-real.json';
  import { clamp, fmt } from './row-vectors';

  const ROWS = 64;
  let position = $state(20);
  let isTrained = $state(false);

  /** The file has each pair once, in hundredths. */
  const alike = (a: number, b: number): number => {
    if (a === b) return 1;
    const table = isTrained ? real.alike.after : real.alike.before;
    return table[Math.max(a, b)][Math.min(a, b)] / 100;
  };
  const line = $derived(Array.from({ length: ROWS }, (_, other) => alike(position, other)));
  const path = $derived(line.map((y, x) => `${x ? 'L' : 'M'}${x} ${y}`).join(''));
  const others = $derived(line.map((y, x) => ({ x, y })).filter(({ x }) => x !== position));
  const closest = $derived(others.reduce((best, next) => (next.y > best.y ? next : best)));

  const along: Constraint = ([x]) => [clamp(Math.round(x), 0, ROWS - 1), 1];
</script>

<div class="widget">
  <p class="try">Drag the orange point along. Which rows are like the one you're on? Then look after training.</p>

  <div class="row" role="group" aria-label="Which rows">
    <button type="button" aria-pressed={!isTrained} onclick={() => (isTrained = false)}>Before training</button>
    <button type="button" aria-pressed={isTrained} onclick={() => (isTrained = true)}>After training</button>
  </div>

  <div>
    <p class="caption">How alike each row is with row <b>{position}</b>, as a cosine</p>
    <div class="stage">
      <Mafs width={740} height={300} viewBox={{ x: [-4, 67], y: [-1.15, 1.25] }} preserveAspectRatio={false} label="How alike the 64 rows are with the one you picked">
        <Coordinates.Cartesian xAxis={false} />
        <path d={path} />
        <!-- After the curve, which would run through the numbers. -->
        <Coordinates.Cartesian grid={false} yAxis={false} />
        <Line.Segment point1={[position, 0]} point2={[position, 1]} color="var(--ink-orange)" weight={2} />
        <MovablePoint bind:x={position} y={1} constrain={along} step={1} color="var(--ink-orange)" label="Position" />
      </Mafs>
    </div>
  </div>

  <p class="says" role="status">The row most like row {position} is row <b>{closest.x}</b>, with a cosine of <b>{fmt(closest.y, 2)}</b>.</p>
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
  .widget > * { min-width: 0; }
  p { margin: 0; }
  b { font-variant-numeric: tabular-nums; }
  .try { font-weight: 600; line-height: 1.5; }
  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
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
  .caption { margin-bottom: 0.35rem; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  path { fill: none; stroke: var(--ink-sea); stroke-width: 2.5; vector-effect: non-scaling-stroke; }
  @media (max-width: 560px) {
    .stage :global(svg) { height: 200px; }
  }
</style>
