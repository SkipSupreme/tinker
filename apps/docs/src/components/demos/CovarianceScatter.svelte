<script lang="ts">
  import { Coordinates, Line, Mafs, MovablePoint, Polygon, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { covariance, mean, spread } from './chance';
  import { CHART, fmt, inChart } from './row-vectors';

  const CLOUDS = {
    'loose cloud': [[-2.4, -0.6], [-1.7, 0.9], [-0.9, -1.5], [-0.1, 0.4], [1, -0.8], [1.6, 1.3], [2.5, -0.1], [3.2, 1.6]],
    arch: [[-3, -1.7], [-2.1, 0.1], [-1.2, 1.3], [-0.4, 1.8], [0.4, 1.8], [1.2, 1.3], [2.1, 0.1], [3, -1.7]],
    'one far away': [[-2.4, -0.9], [-1.6, -0.9], [-2, -0.5], [-2, -1.3], [-2, -0.9], [-2.3, -0.6], [-1.7, -0.6], [3.3, 2]],
  } satisfies Record<string, Vec2[]>;
  type Name = keyof typeof CLOUDS;
  const NAMES = Object.keys(CLOUDS) as Name[];

  /** The button that was pressed last, until a point moves. */
  let cloud = $state<Name | null>('loose cloud');
  let points = $state(CLOUDS['loose cloud'].map(([x, y]) => ({ x, y })));
  function show(name: Name) {
    cloud = name;
    points = CLOUDS[name].map(([x, y]) => ({ x, y }));
    given = GOALS.map((goal) => goal.met());
  }
  function move(i: number, to: Partial<{ x: number; y: number }>) {
    cloud = null;
    Object.assign(points[i], to);
  }

  const xs = $derived(points.map((p) => p.x));
  const ys = $derived(points.map((p) => p.y));
  const middle = $derived<Vec2>([mean(xs), mean(ys)]);
  const cov = $derived(covariance(xs, ys));
  /** When every x or every y is the same, there is no spread to divide by. */
  const flat = $derived([xs, ys].some((values) => values.every((v) => v === values[0])));
  const r = $derived(flat ? 0 : cov / (spread(xs) * spread(ys)));

  const boxes = $derived(
    points.map(({ x, y }) => ({
      corners: [middle, [x, middle[1]], [x, y], [middle[0], y]] as Vec2[],
      ink: (x - middle[0]) * (y - middle[1]) >= 0 ? 'var(--ink-teal)' : 'var(--ink-red)',
    })),
  );

  const GOALS = [
    { says: 'r of 0.9 or more', met: () => r >= 0.9 },
    { says: 'r of −0.9 or less', met: () => r <= -0.9 },
  ];
  let done = $state([false, false]);
  /** Goals that a button's cloud met by itself. One counts again once the points have left it. */
  let given = [false, false];
  let stage: HTMLDivElement;
  $effect(() => {
    if (cloud) return;
    given = GOALS.map((goal, i) => given[i] && goal.met());
    const at = GOALS.findIndex((goal, i) => !done[i] && !given[i] && goal.met());
    if (at === -1) return;
    done[at] = true;
    celebrateCorrect(stage);
  });
</script>

<div class="widget">
  <p class="try">Drag the points. Can you reach both goals?</p>

  <div class="chips">
    {#each NAMES as name (name)}
      <button type="button" aria-pressed={cloud === name} onclick={() => show(name)}>{name}</button>
    {/each}
  </div>

  <div class="stage" bind:this={stage}>
    <Mafs {...CHART} label="Eight points, each with a box that reaches to the average point">
      <Coordinates.Cartesian />
      {#each boxes as { corners, ink }, i (i)}
        <Polygon points={corners} color={ink} weight={1} fillColor={ink} fillOpacity={0.16} />
      {/each}
      <Line.Segment point1={[middle[0], -3]} point2={[middle[0], 3]} color="var(--site-fg)" weight={1.5} svg={{ 'stroke-dasharray': '5 4' }} />
      <Line.Segment point1={[-4, middle[1]]} point2={[4, middle[1]]} color="var(--site-fg)" weight={1.5} svg={{ 'stroke-dasharray': '5 4' }} />
      {#each points as { x, y }, i (i)}
        <MovablePoint
          bind:x={() => x, (to) => move(i, { x: to })}
          bind:y={() => y, (to) => move(i, { y: to })}
          constrain={inChart}
          color="var(--ink-sea)"
          label="Point {i + 1}"
        />
      {/each}
    </Mafs>
  </div>

  <p>The dashed lines cross at the average point. <b class="teal">Teal</b> boxes count as positive, <b class="red">red</b> ones as negative.</p>

  <div class="readouts" role="status">
    <span>average box<br />(covariance)</span>
    <strong>{fmt(cov, 2)}</strong>
    <span>correlation, r</span>
    <strong>{flat ? 'none' : fmt(r, 2)}</strong>
  </div>
  <div class="meter" aria-hidden="true">
    <i style:left="{50 + 50 * Math.min(0, r)}%" style:width="{50 * Math.abs(r)}%"></i>
  </div>
  <div class="ends" aria-hidden="true"><span>−1</span><span>0</span><span>1</span></div>

  <ul class="goals">
    {#each GOALS as goal, i (goal.says)}
      <li class={{ met: done[i] }}><span class="tick" aria-hidden="true">{done[i] ? '✓' : ''}</span>{goal.says}<span class="sr-only">{done[i] ? ', done' : ', not yet'}</span></li>
    {/each}
  </ul>
</div>

<style>
  .widget {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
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
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }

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

  .teal { color: var(--ink-teal-text); }
  .red { color: var(--ink-red-text); }
  .readouts { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1rem; line-height: 1.3; }
  strong { min-width: 5ch; font-variant-numeric: tabular-nums; font-size: 1.6rem; }
  .meter {
    position: relative;
    height: 12px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--site-fg) 10%, transparent);
  }
  .meter::after {
    content: '';
    position: absolute;
    inset: -4px auto -4px calc(50% - 1px);
    width: 2px;
    background: var(--site-fg-muted);
  }
  .meter i { position: absolute; inset-block: 0; background: var(--ink-sea); }
  .ends { display: grid; grid-template-columns: 1fr auto 1fr; margin-top: -0.6rem; font-size: 0.875rem; color: var(--site-fg-muted); }
  .ends :last-child { text-align: right; }

  .goals { display: flex; flex-wrap: wrap; gap: 0.4rem 1.5rem; margin: 0; padding: 0; list-style: none; }
  .goals li { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
  .tick {
    display: grid;
    place-items: center;
    width: 1.35rem;
    height: 1.35rem;
    border: 1.5px solid var(--input-border);
    border-radius: 50%;
    font-size: 0.85rem;
    font-weight: 700;
  }
  .met { color: var(--ok-text); font-weight: 600; }
  .met .tick { border-color: var(--ok-text); }
</style>
