<script lang="ts">
  /**
   * Draw a learning rate schedule, and a toy run follows it at once. The toy is
   * 64 weights, each in a bowl of its own, with noisy slopes and the same Adam
   * arithmetic as the model in the last module. It is not that model.
   */
  import { Mafs, MovablePoint, Text, type Constraint, type Vec2 } from 'svelte-mafs';
  import { fillNormal, seededRng } from '../../lib/m18/engine/rng';
  import { clamp, fmt } from './row-vectors';

  const SHAPES = ['Flat', 'Straight line', 'Cosine'] as const;
  interface Schedule {
    shape: (typeof SHAPES)[number];
    /** Hundreds of steps, so that one arrow key press is a sensible move along the chart and up it. */
    warmup: number;
    /** Learning rates are in thousandths, for the same reason. */
    peak: number;
    finish: number;
  }
  const RECIPE: Schedule = { shape: 'Cosine', warmup: 1, peak: 3, finish: 0.3 };
  const STEPS = 2000;

  let shape: Schedule['shape'] = $state('Flat');
  let warmup = $state(1);
  let peak = $state(0.4);
  let finish = $state(0.2);
  const mine = $derived<Schedule>({ shape, warmup, peak, finish: shape === 'Flat' ? peak : finish });

  /** The same formula as cosineLR in the model's own code. Steps count from 0. */
  function rateAt({ shape, warmup, peak, finish }: Schedule, step: number): number {
    const warm = Math.round(100 * warmup);
    if (step < warm) return (peak * (step + 1)) / warm;
    const done = (step - warm) / (STEPS - warm);
    const left = shape === 'Cosine' ? (1 + Math.cos(Math.PI * done)) / 2 : 1 - done;
    return finish + (peak - finish) * left;
  }

  const WEIGHTS = 64;
  /** The sharpest bowl curves 10 times as much as the flattest. */
  const CURVES = Array.from({ length: WEIGHTS }, (_, i) => 10 ** (i / (WEIGHTS - 1)));
  /** How far off each slope is, as if it came from a batch. The same misses every time, so only the schedule matters. */
  const MISSES = new Float32Array(STEPS * WEIGHTS);
  fillNormal(MISSES, 1, seededRng('schedule'));
  const EVERY = 20;

  /** The share of the loss still left, averaged over every 20 steps. */
  function train(schedule: Schedule): number[] {
    const w = new Float64Array(WEIGHTS).fill(0.3);
    const m = new Float64Array(WEIGHTS);
    const v = new Float64Array(WEIGHTS);
    const left = new Array<number>(STEPS / EVERY).fill(0);
    let start = 0;
    for (let step = 0; step < STEPS; step++) {
      const rate = rateAt(schedule, step) / 1000;
      const fix1 = 1 - 0.9 ** (step + 1);
      const fix2 = 1 - 0.95 ** (step + 1);
      let loss = 0;
      for (let i = 0; i < WEIGHTS; i++) {
        loss += (CURVES[i] * w[i] * w[i]) / 2;
        const slope = CURVES[i] * w[i] + MISSES[step * WEIGHTS + i];
        m[i] = 0.9 * m[i] + 0.1 * slope;
        v[i] = 0.95 * v[i] + 0.05 * slope * slope;
        w[i] -= (rate * (m[i] / fix1)) / (Math.sqrt(v[i] / fix2) + 1e-8);
      }
      if (step === 0) start = loss;
      left[Math.floor(step / EVERY)] += loss / start / EVERY;
    }
    return left;
  }
  const ending = (left: number[]) => left.slice(-5).reduce((sum, share) => sum + share, 0) / 5;
  const percent = (share: number) => `${fmt(100 * share, 2)}%`;

  const myRun = $derived(train(mine));
  const recipeRun = train(RECIPE);

  const moveTop: Constraint = ([x, y]) => [clamp(Math.round(x * 5) / 5, 0, 10), clamp(Math.round(y * 5) / 5, 0.2, 10)];
  const moveFinish: Constraint = ([, y]) => [20, clamp(Math.round(y * 10) / 10, 0, peak)];
  function setPeak(y: number) {
    peak = y;
    finish = Math.min(finish, y);
  }

  // Drawing. The numbers on the axes need the same room on a phone as on a desk: 46 px on the left, 18 on the right.
  let width = $state(740);
  const perPx = $derived(20 / (width - 64));
  const xRange = $derived<Vec2>([-46 * perPx, 20 + 18 * perPx]);
  /** A phone gets taller charts. Up and across have nothing to do with each other here, so nothing is distorted. */
  const tall = $derived(width < 480 ? 1.4 : 1);
  const line = (points: Vec2[]) => `M${points.map((p) => p.join(' ')).join('L')}`;
  const curve = (s: Schedule) => line(Array.from({ length: STEPS / 10 }, (_, k): Vec2 => [k / 10, rateAt(s, 10 * k)]).concat([[20, rateAt(s, STEPS - 1)]]));
  const fall = (left: number[]) => line(left.map((share, k): Vec2 => [(k + 0.5) / 5, Math.log10(share)]));
</script>

{#snippet frame(low: number, high: number, ticks: [number, string][])}
  <path d="{ticks.map(([y]) => `M0 ${y}H20`).join('')}{[5, 10, 15, 20].map((x) => `M${x} ${low}V${high}`).join('')}" class="grid" />
  <path d="M0 {low}V{high}M0 {low}H20" class="axis" />
  {#each [5, 10, 15, 20] as x (x)}
    <Text {x} y={low - 0.1 * (high - low)} latex={`${100 * x}`} size={14} />
  {/each}
  {#each ticks as [y, latex] (y)}
    <Text x={xRange[0] / 2} {y} {latex} size={14} />
  {/each}
{/snippet}

<div class="widget">
  <p class="try">Keep the rate flat at first. What's the best you can do? Then let it fall.</p>

  <div>
    <p class="caption"><span>the learning rate at each step</span><span><i class="grey"></i>the recipe</span></p>
    <div class="stage" bind:clientWidth={width}>
      <Mafs width={740} height={250 * tall} viewBox={{ x: xRange, y: [-2, 11.1] }} preserveAspectRatio={false} label="The learning rate over 2,000 steps">
        {@render frame(0, 11.1, [[5, '0.005'], [10, '0.01']])}
        <path d={curve(RECIPE)} class="recipe" />
        <path d={curve(mine)} class="mine" />
        <MovablePoint bind:x={warmup} bind:y={() => peak, setPeak} constrain={moveTop} step={0.2} color="var(--ink-orange)" label="End of the warmup and highest learning rate, in hundreds of steps and thousandths" />
        {#if shape !== 'Flat'}
          <MovablePoint x={20} bind:y={finish} constrain={moveFinish} step={0.1} color="var(--ink-orange)" label="Learning rate at the finish, in thousandths" />
        {/if}
      </Mafs>
    </div>
  </div>

  <div>
    <p class="caption"><span>how much of the loss is left, in a toy run of 2,000 steps</span></p>
    <div class="stage">
      <Mafs width={740} height={250 * tall} viewBox={{ x: xRange, y: [-4.05, 0.35] }} preserveAspectRatio={false} label="How much of the loss is left at each step of a toy run">
        {@render frame(-3.4, 0.35, [[0, '100\\%'], [-1, '10\\%'], [-2, '1\\%'], [-3, '0.1\\%']])}
        <path d={fall(recipeRun)} class="recipe" />
        <path d={fall(myRun)} class="run" />
      </Mafs>
    </div>
  </div>

  <div class="chips" role="group" aria-label="What the learning rate does after the warmup">
    {#each SHAPES as name (name)}
      <button type="button" aria-pressed={shape === name} onclick={() => (shape = name)}>{name}</button>
    {/each}
  </div>

  <div role="status">
    <dl>
      <div><dt>your schedule</dt><dd>{warmup === 0 ? 'no warmup' : `${Math.round(100 * warmup).toLocaleString('en-US')} steps up`}, {shape === 'Flat' ? `then ${fmt(peak / 1000, 4)}` : `${fmt(peak / 1000, 4)} down to ${fmt(finish / 1000, 4)}`}</dd></div>
      <div><dt><i class="sea"></i>your run</dt><dd class="big">{percent(ending(myRun))} left</dd></div>
      <div><dt><i class="grey"></i>the recipe</dt><dd class="big">{percent(ending(recipeRun))} left</dd></div>
    </dl>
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
  .caption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1rem; margin-bottom: 0.4rem; font-size: 0.9rem; color: var(--site-fg-muted); }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }

  .stage path { fill: none; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
  .grid { stroke: var(--mafs-grid-color); }
  .axis { stroke: var(--mafs-fg); }
  .recipe { stroke: var(--site-fg-muted); stroke-width: 2; }
  .mine { stroke: var(--ink-orange); stroke-width: 3; }
  .run { stroke: var(--ink-sea); stroke-width: 2.5; }

  .chips { display: flex; flex-wrap: wrap; gap: 0.6rem; }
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

  dl { display: grid; gap: 0.35rem; font-variant-numeric: tabular-nums; }
  dl div { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 1rem; }
  i { display: inline-block; width: 18px; height: 3px; margin-right: 0.6rem; border-radius: 2px; vertical-align: middle; background: var(--ink-sea); }
  i.grey { background: var(--site-fg-muted); }
  dd { font-weight: 600; }
  .big { font-size: 1.25rem; font-weight: 700; }
</style>
