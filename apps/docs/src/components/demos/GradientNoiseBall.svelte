<script lang="ts">
  /**
   * One run of gradient descent on a round bowl, L = ½(x² + y²), with slopes
   * that are guesses from a batch. Each example's slope misses by about 1 each
   * way, so the average of B of them misses by about 1/√B.
   */
  import { Circle, Mafs, MovablePoint, Tex, type Constraint, type Vec2 } from 'svelte-mafs';
  import { fillNormal, seededRng } from '../../lib/m18/engine/rng';
  import { clamp, fmt, tenths } from './row-vectors';

  interface Props {
    /**
     * wander  one slider, for the size of the batch
     * rule    the learning rate as well, and the formula to check
     */
    show?: 'wander' | 'rule';
  }
  let { show = 'wander' }: Props = $props();

  /** Four times as many each time. The last one reads everything, so its slope is exact. */
  const BATCHES = [1, 4, 16, 64, 256, Infinity];
  let size = $state(1);
  const batch = $derived(BATCHES[size]);
  let rate = $state(0.2);
  let x = $state(-1.8);
  let y = $state(1);
  const keep: Constraint = (p) => [clamp(tenths(p[0]), -2.2, 2.2), clamp(tenths(p[1]), -1.2, 1.2)];

  const DRAWN = 300;
  /** Long enough for the average to come out within a few percent. */
  const LONG = 40_000;
  let roll = $state(1);
  const dice = $derived.by(() => {
    const misses = new Float32Array(2 * LONG);
    fillNormal(misses, 1, seededRng(`batches ${roll}`));
    return misses;
  });

  /** The first steps, to draw, and the typical distance once the start has worn off. */
  const run = $derived.by(() => {
    const miss = 1 / Math.sqrt(batch);
    const path: Vec2[] = [[x, y]];
    let [px, py] = [x, y];
    let squares = 0;
    for (let k = 0; k < LONG; k++) {
      px -= rate * (px + miss * dice[2 * k]);
      py -= rate * (py + miss * dice[2 * k + 1]);
      if (k < DRAWN) path.push([px, py]);
      if (k >= 1000) squares += px * px + py * py;
    }
    return { path, typical: Math.sqrt(squares / (LONG - 1000)) };
  });
  const formula = $derived(Math.sqrt((2 * rate) / (batch * (2 - rate))));

  let width = $state(740);
  const dot = $derived((3 * 4.8) / width);
</script>

<div class="widget">
  <p class="try">
    {#if show === 'wander'}
      Make the batch bigger, one notch at a time. What happens to the cloud?
    {:else}
      Move both sliders. Can you make the two numbers disagree?
    {/if}
  </p>

  <div>
    <p class="caption"><span>A map of the loss, seen from above. The bluer, the lower.</span><span>one dot for each of {DRAWN} steps</span></p>
    <div class="stage" bind:clientWidth={width}>
      <Mafs width={740} height={432} viewBox={{ x: [-2.4, 2.4], y: [-1.4, 1.4] }} label="A map of a round bowl, and one run looking for the bottom of it">
        {#each [2.8, 2.4, 2, 1.6, 1.2, 0.8, 0.4] as r (r)}
          <Circle center={[0, 0]} radius={r} color="var(--ink-sea)" weight={1} opacity={0.35} fillColor="var(--ink-sea)" fillOpacity={0.05} />
        {/each}
        <path d="M{run.path.map((p) => p.join(' ')).join('L')}" class="trail" />
        {#each run.path as [cx, cy], k (k)}
          <circle {cx} {cy} r={dot} class="spot" />
        {/each}
        {#if batch !== Infinity}
          <Circle center={[0, 0]} radius={run.typical} color="var(--ink-teal)" weight={3} />
        {/if}
        <MovablePoint bind:x bind:y constrain={keep} color="var(--ink-orange)" label="Where the run starts" />
      </Mafs>
    </div>
  </div>

  <div class="sliders">
    <label>
      <span>batch <Tex math="B" /> = {batch === Infinity ? 'all of it' : batch}</span>
      <input type="range" min="0" max={show === 'wander' ? 5 : 4} step="1" bind:value={size} aria-label="Examples in a batch" aria-valuetext={batch === Infinity ? 'all of them' : String(batch)} />
    </label>
    {#if show === 'rule'}
      <label><span>learning rate <Tex math="\eta" /> = {rate.toFixed(2)}</span><input type="range" min="0.02" max="0.5" step="0.02" bind:value={rate} aria-label="Learning rate" /></label>
    {/if}
  </div>

  <dl>
    {#if show === 'wander'}
      <div><dt><i></i>typical distance from the bottom</dt><dd><span role="status">{batch === Infinity ? '0' : fmt(run.typical, 2)}</span></dd></div>
      <div><dt>examples read in {DRAWN} steps</dt><dd>{batch === Infinity ? 'all, every step' : (DRAWN * batch).toLocaleString('en-US')}</dd></div>
    {:else}
      <div><dt><i></i>typical distance, measured</dt><dd><span role="status">{fmt(run.typical, 3)}</span></dd></div>
      <div><dt><Tex math={'\\sqrt{\\dfrac{2\\eta}{B\\,(2 - \\eta)}}'} /></dt><dd>{fmt(formula, 3)}</dd></div>
    {/if}
  </dl>
  <button type="button" onclick={() => roll++}>New dice</button>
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
  .trail {
    fill: none;
    stroke: var(--ink-orange);
    stroke-opacity: 0.35;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }
  .spot { fill: var(--ink-orange); }

  .sliders { display: grid; gap: 0.25rem 1.5rem; font-variant-numeric: tabular-nums; }
  .sliders label { display: grid; grid-template-columns: 11.5rem 1fr; align-items: center; }
  @media (max-width: 30rem) {
    .sliders label { grid-template-columns: 1fr; }
  }

  dl { display: grid; gap: 0.35rem; }
  dl div { display: flex; align-items: baseline; justify-content: space-between; gap: 0 1rem; }
  dt { display: flex; align-items: center; gap: 0.6rem; }
  dt i { flex: none; width: 13px; height: 13px; border: 3px solid var(--ink-teal); border-radius: 50%; }
  dd { font-size: 1.25rem; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }

  button {
    justify-self: start;
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  button:hover { border-color: var(--river); }
</style>
