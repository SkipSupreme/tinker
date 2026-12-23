<script lang="ts">
  /**
   * The number e, found three ways: where (1 + 1/n)^n settles, the base whose
   * curve has slope 1 at x = 0, and the base whose curve is its own slope.
   */
  import { Coordinates, Line, Mafs, Plot, Point, Tex, Text } from 'svelte-mafs';

  interface Props {
    show?: 'limit' | 'slope' | 'itself';
  }
  const { show = 'slope' }: Props = $props();

  // The limit. Round values of n, so 10,000 is a stop and not a lucky pixel.
  const STOPS = [0, 1, 2, 3, 4, 5].flatMap((k) => [1, 2, 5].map((m) => m * 10 ** k)).concat(1e6);
  const climb = (n: number) => (1 + 1 / n) ** n;
  let stop = $state(0);
  const n = $derived(STOPS[stop]);
  const grouped = $derived(n.toLocaleString('en-US').replaceAll(',', '{,}'));

  // The base. A slider this short can't hit e, so anything close counts.
  let dragged = $state(2);
  const b = $derived(Math.abs(dragged - Math.E) < 0.03 ? Math.E : dragged);
  const slopeAt0 = $derived(Math.log(b));
  /** Half the width of the tangent. It keeps its length as it tilts, and stays above the numbers for x. */
  const arm = $derived(1.1 / Math.hypot(1, slopeAt0));
</script>

{#if show === 'limit'}
  <div class="widget">
    <p class="try">Slide <Tex math="n" /> up and see where the dot settles.</p>
    <label>
      <Tex math={`n = ${grouped}`} />
      <input type="range" min="0" max={STOPS.length - 1} step="1" bind:value={stop} aria-label="Value of n" aria-valuetext={String(n)} />
    </label>
    <div class="stage line">
      <Mafs width={460} height={96} viewBox={{ x: [1.93, 3.07], y: [-0.65, 1.15] }} preserveAspectRatio={false} label="A number line from 2 to 3 with e marked">
        <Coordinates.Cartesian yAxis={false} grid={false} />
        <Line.Segment point1={[Math.E, -0.35]} point2={[Math.E, 0.5]} color="var(--ink-teal)" weight={2} />
        <Text x={Math.E} y={0.8} latex="e" size={18} color="var(--ink-teal-text)" />
        {#each STOPS.slice(0, stop) as past (past)}
          <Point x={climb(past)} y={0} color="var(--ink-orange)" opacity={0.25} />
        {/each}
        <Point x={climb(n)} y={0} color="var(--ink-orange)" />
      </Mafs>
    </div>
    <p class="answer" aria-live="polite">
      <Tex math={`\\left(1 + \\tfrac{1}{${grouped}}\\right)^{${grouped}} = `} />
      <strong>{climb(n).toFixed(5)}</strong>
    </p>
  </div>
{:else}
  <div class="widget beside">
    <p class="try">
      {#if show === 'itself'}
        Change the base <Tex math="b" /> until the two curves are one.
      {:else}
        Change the base <Tex math="b" /> until the slope at <Tex math="x = 0" /> is 1.
      {/if}
    </p>
    <div class="controls">
      <label>
        <Tex math={`b = ${b.toFixed(3)}`} />
        <input type="range" min="1" max="5" step="0.01" bind:value={dragged} aria-label="Base b" aria-valuetext={b.toFixed(3)} />
      </label>
      {#if show === 'itself'}
        <ul>
          <li><i class="sea"></i>height, <Tex math="b^x" /></li>
          <li><i class="red"></i>slope at each <Tex math="x" /></li>
        </ul>
      {/if}
      <p class="answer" aria-live="polite">
        {#if show === 'itself'}
          slope = <strong>{slopeAt0.toFixed(3)}</strong> × height
        {:else}
          slope at 0 = <strong>{slopeAt0.toFixed(3)}</strong>
        {/if}
      </p>
    </div>
    <!-- One unit is as wide as it is tall, so slope 1 looks like 45°. -->
    <div class="stage">
      <Mafs width={440} height={420} viewBox={{ x: [-2.2, 2.2], y: [-0.6, 3.6] }} label="The curve y = b to the x">
        <Coordinates.Cartesian xAxis={false} yAxis={false} />
        <Plot.OfX y={(x) => b ** x} color="var(--ink-sea)" weight={3} />
        {#if show === 'itself'}
          <Plot.OfX y={(x) => slopeAt0 * b ** x} color="var(--ink-red)" weight={3} style="dashed" />
        {:else}
          <Line.Segment point1={[-arm, 1 - arm * slopeAt0]} point2={[arm, 1 + arm * slopeAt0]} color="var(--ink-orange)" weight={2.5} />
        {/if}
        <Line.Segment point1={[-2.2, 0]} point2={[2.2, 0]} color="var(--mafs-fg)" weight={1} />
        <Line.Segment point1={[0, -0.6]} point2={[0, 3.6]} color="var(--mafs-fg)" weight={1} />
        {#each [-2, -1, 1, 2] as at (at)}<Text x={at} y={-0.2} latex={String(at)} size={14} />{/each}
        <!-- Heights go at the edge, because every one of these curves runs through (0, 1). -->
        {#each [1, 2, 3] as at (at)}<Text x={-2.06} y={at + 0.15} latex={String(at)} size={14} />{/each}
        {#if show === 'slope'}<Point x={0} y={1} color="var(--ink-orange)" />{/if}
      </Mafs>
    </div>
  </div>
{/if}

<style>
  .widget {
    display: grid;
    gap: 0.75rem;
    padding: clamp(0.9rem, 3vw, 1.25rem);
    background: var(--demo-card);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    box-shadow: var(--shadow-card);
    font-size: 1rem;
    line-height: 1.5;
    font-variant-numeric: tabular-nums;
  }
  .controls { display: grid; gap: 0.75rem; align-content: start; }
  p { margin: 0; }
  .try { font-weight: 600; }
  label { display: grid; gap: 0.25rem; }
  input { width: 100%; }

  .stage {
    overflow: hidden;
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  .line :global(svg) { height: 96px; }

  /* As tall as it gets, so the page below stays put as n grows. */
  .answer { min-height: 2.25rem; }
  .answer strong { font-size: 1.375rem; color: var(--ink-orange-text); }
  ul { display: grid; gap: 0.25rem; margin: 0; padding: 0; list-style: none; }
  li { margin: 0; }
  i { display: inline-block; width: 1.5rem; margin-right: 0.6rem; border-top: 3px solid; vertical-align: middle; }
  .sea { color: var(--ink-sea); }
  .red { border-top-style: dashed; color: var(--ink-red); }

  @media (min-width: 700px) {
    .beside { grid-template-columns: 1.3fr 1fr; grid-template-rows: auto 1fr; column-gap: 1.5rem; }
    .beside .stage { grid-area: 1 / 1 / 3; }
  }
</style>
