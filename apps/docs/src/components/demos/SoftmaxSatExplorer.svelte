<script lang="ts">
  /**
   * Eight keys score against one query. Every score is a sum of random
   * products, so the longer the lists, the further apart the scores end up, and
   * softmax gives nearly everything to whichever is ahead.
   */
  import { Coordinates, Line, Mafs, Point, Tex } from 'svelte-mafs';
  import { fillNormal, seededRng } from '../../lib/m18/engine/rng';
  import { fmt } from './row-vectors';
  import { softmax } from './surprise';

  const KEYS = 8;
  const LONGEST = 64;
  /** Room beside the axis for its numbers, in px, so the orange line never runs through them. */
  const ROOM = 34;

  let width = $state(680);
  let size = $state(2);
  let isDivided = $state(false);
  let draw = $state(1);

  /** One line per key: its score when only the first n numbers of the lists count. */
  const walks = $derived.by(() => {
    const rng = seededRng(`eight keys ${draw}`);
    const list = (): Float32Array => {
      const numbers = new Float32Array(LONGEST);
      fillNormal(numbers, 1, rng);
      return numbers;
    };
    const query = list();
    return Array.from({ length: KEYS }, () => {
      const key = list();
      const walk = [0];
      query.forEach((q, i) => walk.push(walk[i] + q * key[i]));
      return walk;
    });
  });
  const at = (walk: readonly number[], n: number): number => (isDivided && n > 0 ? walk[n] / Math.sqrt(n) : walk[n]);

  const scores = $derived(walks.map((walk) => at(walk, size)));
  const shares = $derived(softmax(scores));
  const top = $derived(scores.indexOf(Math.max(...scores)));
  const slope = $derived(shares[top] * (1 - shares[top]));

  const path = (walk: readonly number[], from: number, to: number): string =>
    walk.slice(from, to + 1).map((_, i) => `${i ? 'L' : 'M'}${from + i} ${at(walk, from + i).toFixed(2)}`).join('');
  const percent = (p: number): string => (p >= 0.995 ? '100%' : p < 0.005 ? '0%' : `${Math.round(100 * p)}%`);
</script>

<div class="widget">
  <p class="try">Slide from 2 numbers up to 64 and watch the shares. Then divide, and slide again.</p>

  <div>
    <p class="caption">Eight scores, one product at a time</p>
    <div class="stage" bind:clientWidth={width}>
      <Mafs width={740} height={270} viewBox={{ x: [(-65 * ROOM) / (width - ROOM), 65], y: [-25, 25] }} preserveAspectRatio={false} label="Eight scores wandering apart as more products are added">
        <Coordinates.Cartesian xAxis={false} />
        {#each walks as walk, i (i)}
          <path d={path(walk, size, LONGEST)} class="ahead" />
          <path d={path(walk, 0, size)} class={['walk', { top: i === top }]} />
        {/each}
        <Line.Segment point1={[size, -25]} point2={[size, 25]} color="var(--ink-orange)" weight={2} />
        <!-- After the lines, which would run through the numbers. -->
        <Coordinates.Cartesian grid={false} yAxis={false} />
        {#each scores as score, i (i)}
          <Point x={size} y={score} color="var(--ink-sea)" opacity={i === top ? 1 : 0.55} />
        {/each}
      </Mafs>
    </div>
  </div>

  <label class="slider">
    <span>Numbers in each key <b>{size}</b></span>
    <!-- As wide as the axis, so the handle stays under the line. -->
    <input type="range" min="1" max={LONGEST} bind:value={size} style:width="calc(100% - {ROOM}px)" style:margin-left="{ROOM}px" />
  </label>

  <div class="row" role="group" aria-label="What goes into softmax">
    <button type="button" aria-pressed={!isDivided} onclick={() => (isDivided = false)}>Raw scores</button>
    <button type="button" aria-pressed={isDivided} onclick={() => (isDivided = true)}>Divided by <Tex math={`\\sqrt{${size}}`} /></button>
    <button type="button" class="button quiet" onclick={() => (draw += 1)}>New random numbers</button>
  </div>

  <div class="bars" role="img" aria-label="Shares of the eight keys: {shares.map(percent).join(', ')}">
    {#each shares as share, i (i)}
      <div class={{ top: i === top }}><span>{percent(share)}</span><i style:height="calc((100% - 1.6rem) * {share})"></i></div>
    {/each}
  </div>

  <p class="says" role="status">
    The top key gets <b>{percent(shares[top])}</b>. The slope of that share, <Tex math="p(1-p)" />, is <b>{fmt(slope, 3)}</b>.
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
  .caption { margin-bottom: 0.35rem; color: var(--site-fg-muted); }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  path { fill: none; stroke: var(--ink-sea); vector-effect: non-scaling-stroke; }
  .walk { stroke-opacity: 0.45; stroke-width: 1.5; }
  .walk.top { stroke-opacity: 1; stroke-width: 2.5; }
  .ahead { stroke-opacity: 0.14; stroke-width: 1.5; }

  .slider { display: grid; gap: 0.25rem; font-weight: 600; }
  .slider b { margin-left: 0.4rem; font-variant-numeric: tabular-nums; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  button:not(.button) {
    padding: 0.4rem 0.9rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    cursor: pointer;
  }
  button:not(.button):hover { border-color: var(--river); }
  button[aria-pressed='true']:not(.button) { border-color: var(--river); background: var(--river); color: var(--river-fg); }
  .button { margin-left: auto; }

  .bars { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: clamp(0.25rem, 1.5vw, 0.75rem); height: 8.5rem; }
  .bars div { display: flex; flex-direction: column; align-items: center; justify-content: end; border-bottom: 2px solid var(--site-border); }
  .bars span { font-size: 0.875rem; line-height: 1.6rem; font-variant-numeric: tabular-nums; }
  .bars i { width: 100%; border-radius: 3px 3px 0 0; background: color-mix(in srgb, var(--ink-sea) 55%, var(--demo-card)); }
  .bars .top span { font-weight: 700; }
  .bars .top i { background: var(--ink-sea); }
  .says { line-height: 1.5; }
  .says b { font-variant-numeric: tabular-nums; }

  @media (max-width: 560px) {
    .stage :global(svg) { height: 180px; }
  }
</style>
