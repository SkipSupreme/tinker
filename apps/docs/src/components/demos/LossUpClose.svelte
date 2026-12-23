<script lang="ts">
  /**
   * The loss of the run we recorded, step by step. Up close it's mostly luck, and an
   * average over many steps brings out where it's going.
   */
  import { Mafs, Point, Text, type Vec2 } from 'svelte-mafs';
  import run from '../../lib/m18/reference-run.json';
  import { fmt } from './row-vectors';

  const { loss, stops } = run;
  const VIEWS = [
    { name: 'The whole run', from: 0, low: 1, high: 4.4, xs: [500, 1000, 1500, 2000], ys: [2, 3, 4] },
    { name: 'The last 500 steps', from: 1500, low: 1.5, high: 1.9, xs: [1600, 1700, 1800, 1900, 2000], ys: [1.6, 1.7, 1.8] },
    { name: 'The last 100', from: 1900, low: 1.5, high: 1.9, xs: [1920, 1940, 1960, 1980, 2000], ys: [1.6, 1.7, 1.8] },
  ];

  let view = $state.raw(VIEWS[2]);
  let over = $state(1);

  /** The mean of the last `over` steps, or of as many as there have been. */
  const averaged = $derived.by(() => {
    let sum = 0;
    return loss.map((l, i) => {
      sum += l - (i >= over ? loss[i - over] : 0);
      return sum / Math.min(over, i + 1);
    });
  });
  const ups = $derived(loss.slice(view.from).filter((l, i, seen) => i > 0 && l > seen[i - 1]).length);
  const changes = $derived(loss.length - view.from - 1);
  const [first, last] = $derived([averaged[view.from], averaged[loss.length - 1]].map((l) => fmt(l, 2)));
  const thousands = (n: number): string => n.toLocaleString('en-US');

  // Drawing. The numbers need the same room on a phone as on a desk: 46 px on the left, 18 on the right.
  let width = $state(740);
  const perPx = $derived((loss.length - view.from) / (width - 64));
  const xRange = $derived<Vec2>([view.from - 46 * perPx, loss.length + 18 * perPx]);
  const height = $derived(view.high - view.low);
  const line = (ys: readonly number[]): string => `M${ys.slice(view.from).map((y, i) => `${view.from + i} ${y}`).join('L')}`;
</script>

<div class="widget">
  <p class="try">Is it still getting better? Average over more steps, and look at more of the run.</p>

  <div class="chips" role="group" aria-label="How much of the run to show">
    {#each VIEWS as v (v.name)}
      <button type="button" aria-pressed={view === v} onclick={() => (view = v)}>{v.name}</button>
    {/each}
  </div>

  <div>
    <!-- Measured here because the chart's height follows from its width, and watching the chart would go in circles. -->
    <p class="key" bind:clientWidth={width}>
      <span><i class="raw"></i>loss on each step's batch</span>
      <span><i class="dot"></i>loss on held-out text</span>
      <!-- Its place is kept, or the slider would move away under a thumb. -->
      <span class={{ unseen: over === 1 }}><i></i>average of <span class="number">{over}</span> steps</span>
    </p>
    <div class="stage">
      <Mafs width={740} height={width < 480 ? 540 : 320} viewBox={{ x: xRange, y: [view.low - 0.14 * height, view.high + 0.03 * height] }} preserveAspectRatio={false} label="The loss from step {thousands(view.from)} to step 2,000">
        <path d="{view.ys.map((y) => `M${view.from} ${y}H${loss.length}`).join('')}{view.xs.map((x) => `M${x} ${view.low}V${view.high}`).join('')}" class="grid" />
        <path d="M{view.from} {view.high}V{view.low}H{loss.length}" class="axis" />
        <Text x={view.from - 25 * perPx} y={view.low - 0.075 * height} latex={String.raw`\text{step}`} />
        {#each view.xs as x (x)}<Text {x} y={view.low - 0.075 * height} latex={`${x}`} />{/each}
        {#each view.ys as y (y)}<Text x={view.from - 25 * perPx} {y} latex={`${y}`} />{/each}
        <path d={line(loss)} class={['raw', { faint: over > 1 }]} />
        {#if over > 1}<path d={line(averaged)} class="average" />{/if}
        {#each stops.filter(({ step }) => step >= view.from) as { step, loss: held } (step)}
          <Point x={step} y={held} color="var(--ink-teal)" />
        {/each}
      </Mafs>
    </div>
  </div>

  <label>
    <span>Average over <strong>{over}</strong> {over === 1 ? 'step' : 'steps'}</span>
    <input type="range" min="1" max="100" bind:value={over} />
  </label>

  <p class="says" role="status">
    The loss went up on <strong>{thousands(ups)}</strong> of these {thousands(changes)} steps.
    {#if over > 1}The average {#if first === last}stayed at{:else}went from <span class="number">{first}</span> to{/if} <span class="number">{last}</span>.{/if}
  </p>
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
  .try { font-weight: 600; line-height: 1.5; }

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

  .key { display: flex; flex-wrap: wrap; gap: 0 1.25rem; margin-bottom: 0.4rem; font-size: 0.9rem; color: var(--site-fg-muted); }
  .key i { display: inline-block; width: 18px; height: 3px; margin-right: 0.5rem; border-radius: 2px; background: var(--ink-sea); vertical-align: middle; }
  .key .unseen { visibility: hidden; }
  .key .raw { opacity: 0.45; }
  .key .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--ink-teal); }

  .stage { overflow: hidden; border-radius: var(--radius-lg); background: var(--demo-stage); }
  .stage :global(svg) { width: 100%; height: auto; }
  path { fill: none; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
  .grid { stroke: var(--mafs-grid-color); }
  .axis { stroke: var(--mafs-fg); }
  path.raw { stroke: var(--ink-sea); stroke-width: 1.5; }
  path.faint { opacity: 0.35; }
  .average { stroke: var(--ink-sea); stroke-width: 3; }

  label { display: grid; }
  strong, .number { font-variant-numeric: tabular-nums; }
  .says { min-height: 3em; line-height: 1.5; }

  @media (max-width: 480px) {
    .says { min-height: 4.5em; }
  }
  @media (max-width: 360px) {
    .says { min-height: 6em; }
  }
</style>
