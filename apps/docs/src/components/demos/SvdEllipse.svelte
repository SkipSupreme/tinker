<script lang="ts">
  import { Coordinates, Line, Mafs, Plot, Point, Tex, Text, Vector, type Vec2 } from 'svelte-mafs';
  import { CHART, apply, clamp, fmt, labelSpot, matrixTex, outline, rotation, times, turnStretchTurn, type Matrix, type Segment } from './row-vectors';

  interface Props {
    /**
     * stages  any matrix, taken apart into turn, stretch, turn
     * cloud   dots slide onto their main direction as the small one is dropped
     */
    show?: 'stages' | 'cloud';
  }
  let { show = 'stages' }: Props = $props();

  const degrees = (angle: number) => (angle * 180) / Math.PI;

  // stages
  // None of them turns the plane over. For one that does, the second stretch
  // comes out negative, and a singular value never is.
  const CHOICES: { name: string; m: Matrix }[] = [
    { name: 'stretch', m: [[1.5, 0.5], [1, 1]] },
    { name: 'shear', m: [[1, 0], [1, 1]] },
    { name: 'collapse', m: [[1.2, 0.6], [0.6, 0.3]] },
  ];
  let choice = $state(0);
  const A = $derived(CHOICES[choice].m);
  const parts = $derived(turnStretchTurn(A));
  /** 0 is the untouched circle, then one unit for each of the three moves. */
  let t = $state(0);
  const done = (stage: number) => clamp(t - stage, 0, 1);
  const soFar = $derived.by((): Matrix => {
    const [s1, s2] = parts.stretch;
    const stretch: Matrix = [[1 + (s1 - 1) * done(1), 0], [0, 1 + (s2 - 1) * done(1)]];
    return times(times(rotation(parts.first * done(0)), stretch), rotation(parts.last * done(2)));
  });
  const circle = (angle: number): Vec2 => [Math.cos(angle), Math.sin(angle)];
  /** The two directions that the first turn brings onto the axes. */
  const special = $derived(rotation(-parts.first));
  const arrows = $derived([apply(special[0], soFar), apply(special[1], soFar)]);

  // cloud
  /** 24 dots made up for this picture, one for each row of a 24 × 2 matrix. Their average is [0, 0]. */
  function makeDots(): Vec2[] {
    let seed = 11;
    const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    const raw = Array.from({ length: 24 }, (): Vec2 => apply([2.9 * next(), 0.75 * next()], rotation(0.45)));
    const mean = [0, 1].map((k) => raw.reduce((sum, p) => sum + p[k], 0) / raw.length);
    return raw.map((p) => [p[0] - mean[0], p[1] - mean[1]]);
  }
  const DOTS = makeDots();
  /** XᵀX. Its first turn lines the main direction of the dots up with the x-axis. */
  const spread = DOTS.reduce<Matrix>((m, [x, y]) => [[m[0][0] + x * x, m[0][1] + x * y], [m[1][0] + x * y, m[1][1] + y * y]], [[0, 0], [0, 0]]);
  const main = rotation(-turnStretchTurn(spread).first);
  let keep = $state(1);
  const kept = $derived(
    DOTS.map((p): Vec2 => {
      const [along, across] = main.map((d) => p[0] * d[0] + p[1] * d[1]);
      return apply([along, across * keep], main);
    }),
  );
  const moved = $derived(DOTS.reduce((sum, p, k) => sum + Math.hypot(p[0] - kept[k][0], p[1] - kept[k][1]), 0) / DOTS.length);

  const lines = $derived<Segment[]>([[[0, 0], arrows[0]], [[0, 0], arrows[1]], ...outline(A), ...outline(soFar)]);
  const spots = $derived(arrows.map((tip) => labelSpot(tip, lines, { reach: 0.4, half: 0.17 })));
</script>

<div class="widget">
  <p class="try">
    {#if show === 'stages'}
      Drag the slider from start to end. Then pick another matrix and do it again.
    {:else}
      Slide to the left and watch every dot give up its small direction.
    {/if}
  </p>

  <div class="stage">
    <Mafs {...CHART} label={show === 'stages' ? 'A circle on its way to becoming an ellipse' : 'A cloud of dots'}>
      <Coordinates.Cartesian />
      {#if show === 'stages'}
        <Plot.Parametric xy={(angle) => apply(circle(angle), A)} t={[0, 2 * Math.PI]} color="var(--ink-teal)" weight={2.5} style="dashed" />
        <Plot.Parametric xy={(angle) => apply(circle(angle), soFar)} t={[0, 2 * Math.PI]} color="var(--site-fg)" weight={2.5} />
        <Vector tail={[0, 0]} tip={arrows[0]} color="var(--ink-sea)" weight={3.5} />
        <Vector tail={[0, 0]} tip={arrows[1]} color="var(--ink-red)" weight={3.5} />
        <!-- The sigmas are how long the arrows have become, so they have no meaning before the stretch. -->
        {#if t > 1}
          <Text x={spots[0][0]} y={spots[0][1]} latex="\sigma_1" color="var(--ink-sea-text)" size={18} />
          {#if Math.hypot(...arrows[1]) > 0.05}<Text x={spots[1][0]} y={spots[1][1]} latex="\sigma_2" color="var(--ink-red-text)" size={18} />{/if}
        {/if}
      {:else}
        <Line.ThroughPoints point1={[0, 0]} point2={main[0]} color="var(--ink-sea)" weight={2} />
        {#each DOTS as from, k (k)}
          <Line.Segment point1={from} point2={kept[k]} color="var(--ink-red)" weight={1.5} opacity={0.6} />
          <Point x={from[0]} y={from[1]} color="var(--site-fg-muted)" opacity={0.3} />
        {/each}
        {#each kept as to, k (k)}
          <Point x={to[0]} y={to[1]} color="var(--ink-sea)" />
        {/each}
      {/if}
    </Mafs>
  </div>

  {#if show === 'stages'}
    <div>
      <input type="range" min="0" max="3" step="0.02" bind:value={t} aria-label="Progress through turn, stretch and turn" />
      <div class="marks">
        <span class={{ on: t > 0 }}><Tex math="U" /><br />turn {fmt(degrees(parts.first), 0)}°</span>
        <span class={{ on: t > 1 }}><Tex math="\Sigma" /><br />stretch by {fmt(parts.stretch[0], 2)} and {fmt(parts.stretch[1], 2)}</span>
        <span class={{ on: t > 2 }}><Tex math={'V^\\top'} /><br />turn {fmt(degrees(parts.last), 0)}°</span>
      </div>
    </div>
    <p class="where" role="status">
      {#if t === 0}
        The dashed ellipse is where <Tex math="A" /> sends the circle.
      {:else if t === 3}
        <code>x @ U @ Σ @ Vᵀ</code> lands exactly where <code>x @ A</code> does.
      {:else}
        So far: <code>x @ U{t > 1 ? ' @ Σ' : ''}{t > 2 ? ' @ Vᵀ' : ''}</code>
      {/if}
    </p>
    <div class="row">
      <Tex math={`A=${matrixTex(A)}`} />
      <span class="chips">
        {#each CHOICES as { name }, k (name)}
          <button type="button" aria-pressed={choice === k} onclick={() => (choice = k)}>{name}</button>
        {/each}
      </span>
    </div>
  {:else}
    <label class="keep">
      <span>keep {Math.round(keep * 100)}% of the small direction</span>
      <input type="range" min="0" max="1" step="0.05" bind:value={keep} />
    </label>
    <dl>
      <div><dt>Numbers to store</dt><dd>{keep === 0 ? '24 + 2 = 26' : '24 × 2 = 48'}</dd></div>
      <div><dt>Average move per dot</dt><dd>{fmt(moved, 2)}</dd></div>
    </dl>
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

  input { width: 100%; }
  .marks {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
    font-size: 0.9rem;
    line-height: 1.35;
    text-align: center;
    font-variant-numeric: tabular-nums;
    color: var(--site-fg-muted);
  }
  .marks .on { color: var(--site-fg); font-weight: 600; }

  .where { min-height: 1.8em; }
  code { white-space: nowrap; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.5rem; }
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

  .keep { display: grid; font-variant-numeric: tabular-nums; }
  dl { display: grid; gap: 0.25rem; }
  dl div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1rem; }
  dd { font-family: var(--font-mono); font-weight: 600; font-variant-numeric: tabular-nums; }
</style>
