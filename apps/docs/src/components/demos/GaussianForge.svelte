<script lang="ts">
  import { Line, Mafs, MovablePoint, Plot, Point, Polygon, Tex, Text, type Vec2 } from 'svelte-mafs';
  import { boxMuller, seededRng } from '../../lib/m18/engine/rng';
  import { areaUnder, bell, diceTotals } from './chance';
  import { clamp, factor, fmt } from './row-vectors';

  interface Props {
    /**
     * area     the chance of landing between two edges is the area between them
     * peak     a narrow bell is a tall one, because the area stays 1
     * settle   the average of more and more rolls of a die
     * dice     the average of a few dice: flat, then a triangle, then a bell
     * stretch  the same 1,000 draws, moved to fit any bell
     */
    show?: 'area' | 'peak' | 'settle' | 'dice' | 'stretch';
  }
  let { show = 'area' }: Props = $props();

  /** Everything but `settle` is drawn on one of these. */
  const CHARTS: Record<'area' | 'peak' | 'dice' | 'stretch', { x: Vec2; top: number; heights: number[]; marks: number[]; label: string }> = {
    area: { x: [-4, 4], top: 0.44, heights: [0.1, 0.2, 0.3, 0.4], marks: [-3, -2, -1, 0, 1, 2, 3], label: 'How likely the bus is to come around each moment' },
    peak: { x: [-4, 4], top: 2.15, heights: [0.5, 1, 1.5, 2], marks: [-3, -2, -1, 0, 1, 2, 3], label: 'A bell curve and its width' },
    dice: { x: [0.5, 6.5], top: 1.15, heights: [0.5, 1], marks: [1, 2, 3, 4, 5, 6], label: 'How likely each average is' },
    stretch: { x: [-6, 6], top: 1.12, heights: [0.5, 1], marks: [-4, -2, 0, 2, 4], label: '1,000 draws and the bell they came from' },
  };

  const chart = $derived(show === 'settle' ? null : CHARTS[show]);
  const [left, right] = $derived(chart?.x ?? [0, 0]);

  const inTwentieths = (v: number, low: number, high: number) => clamp(Math.round(v * 20) / 20, low, high);

  // area
  let edgeA = $state(-1);
  let edgeB = $state(1);
  const from = $derived(Math.min(edgeA, edgeB));
  const to = $derived(Math.max(edgeA, edgeB));
  const chance = $derived(areaUnder(bell, from, to));
  /** With no width left, the average height is the height of the curve. */
  const averageHeight = $derived(to > from ? chance / (to - from) : bell(from));
  const strip = $derived.by((): Vec2[] => {
    const along = Array.from({ length: 41 }, (_, i) => from + (i / 40) * (to - from));
    return [[from, 0], ...along.map((x): Vec2 => [x, bell(x)]), [to, 0]];
  });
  const onAxis = ([x]: Vec2): Vec2 => [inTwentieths(x, -3.5, 3.5), 0];

  // peak and stretch. The handle for sigma stays at one height, so a finger never slides off it.
  let mu = $state(0);
  let sigma = $state(1);
  const curve = $derived((x: number) => bell(x, mu, sigma));
  const range = $derived<Vec2>(show === 'peak' ? [0.2, 1.5] : [0.5, 2]);
  /** As high as the shoulder of the widest bell. */
  const rail = $derived(bell(range[1], 0, range[1]));
  const onRail = ([x]: Vec2): Vec2 => [mu + inTwentieths(x - mu, ...range), rail];
  const onTop = ([x]: Vec2): Vec2 => [inTwentieths(x, -2, 2), curve(mu)];

  // The computer's draws and rolls are the same every time the page loads. The last lesson of the module says so.
  const DRAWS = 1000;
  const BIN = 0.5;
  const forDraws = seededRng('tinker');
  const draws = Array.from({ length: DRAWS / 2 }, () => boxMuller(forDraws)).flat();
  const bins = Array.from({ length: 16 }, (_, i) => {
    const low = -4 + i * BIN;
    return { low, count: draws.filter((z) => z >= low && z < low + BIN).length };
  });
  const moved = $derived(sigma * draws[0] + mu);

  // settle
  const ROLLS = 10_000;
  const forRolls = seededRng('tinker');
  /** The average after 1 roll, after 2, and so on to the last. */
  function roll(): number[] {
    let total = 0;
    return Array.from({ length: ROLLS }, (_, i) => (total += 1 + Math.floor(6 * forRolls())) / (i + 1));
  }
  let runs = $state.raw([roll()]);
  const averages = $derived(runs[runs.length - 1]);
  /** Along the chart, rolls go up by powers of ten. */
  let power = $state(1);
  const rolls = $derived(Math.round(10 ** power));
  const onWholeRolls = ([x]: Vec2): Vec2 => [Math.log10(clamp(Math.round(10 ** x), 1, ROLLS)), 1];
  /** Enough stops to draw a line through. */
  const STOPS = [...new Set(Array.from({ length: 241 }, (_, i) => Math.round(10 ** (i / 60))))];
  const path = (points: Vec2[]) => `M${points.map((p) => p.join(' ')).join('L')}`;
  /** No average is below 1 or above 6. */
  const funnel = path([
    ...STOPS.map((n): Vec2 => [Math.log10(n), Math.min(6, 3.5 + 2 * typicalMiss(n))]),
    ...STOPS.map((n): Vec2 => [Math.log10(n), Math.max(1, 3.5 - 2 * typicalMiss(n))]).reverse(),
  ]);

  // dice
  let n = $state(1);
  const totals = $derived(diceTotals(n));
  /** The standard deviation of the average of n dice. One die has a variance of 35/12. */
  function typicalMiss(n: number): number {
    return Math.sqrt(35 / 12 / n);
  }
</script>

{#snippet sigmaHandle()}
  <Line.Segment point1={[mu, rail]} point2={[mu + sigma, rail]} color="var(--ink-orange)" weight={3} />
  <Line.Segment point1={[mu + sigma, 0]} point2={[mu + sigma, curve(mu + sigma)]} color="var(--ink-orange)" weight={1.5} svg={{ 'stroke-dasharray': '4 4' }} />
  <MovablePoint
    bind:x={() => mu + sigma, (x) => (sigma = inTwentieths(x - mu, ...range))}
    y={rail}
    constrain={onRail}
    step={0.05}
    color="var(--ink-orange)"
    label="How wide the bell is, sigma"
  />
  <Text x={mu + sigma + (show === 'peak' ? 0.8 : 1.2)} y={1.5 * rail} latex="\sigma" color="var(--ink-orange-text)" size={18} />
{/snippet}

{#snippet readout(name: string, value: string)}
  <div><span>{name}</span><strong>{value}</strong></div>
{/snippet}

<div class="widget">
  <p class="try">
    {#if show === 'area'}
      Drag the orange edges to find the chance that the bus comes between them. Then squeeze them together.
    {:else if show === 'peak'}
      Drag the orange handle to make the bell narrower. Can its top get past 1?
    {:else if show === 'settle'}
      Drag the orange line from the first roll to the last. Then roll again. Where do the averages end up?
    {:else if show === 'dice'}
      Average more dice. What happens to the shape, and to the width?
    {:else}
      Drag the two orange handles. The same 1,000 draws come along.
    {/if}
  </p>

  <div class="stage">
    {#if !chart}
      <Mafs width={720} height={360} viewBox={{ x: [-0.45, 4.4], y: [0.1, 6.3] }} preserveAspectRatio={false} label="The average of the rolls so far">
        <path d="{funnel}Z" class="funnel" />
        {#each [1, 2, 3, 4, 5, 6] as face (face)}
          <Line.Segment point1={[0, face]} point2={[4, face]} color="var(--mafs-grid-color)" weight={1} />
          <Text x={-0.22} y={face} latex={String(face)} />
        {/each}
        {#each ['1', '10', '100', '1{,}000', '10{,}000'] as mark, i (mark)}<Text x={i} y={0.42} latex={mark} />{/each}
        <Line.Segment point1={[0, 3.5]} point2={[4, 3.5]} color="var(--ink-teal)" weight={2} svg={{ 'stroke-dasharray': '7 5' }} />
        {#each runs as run, i (run)}
          <path d={path(STOPS.map((stop) => [Math.log10(stop), run[stop - 1]]))} class={['run', { old: i < runs.length - 1 }]} />
        {/each}
        <Line.Segment point1={[power, 1]} point2={[power, averages[rolls - 1]]} color="var(--ink-orange)" weight={3} />
        <MovablePoint bind:x={power} y={1} constrain={onWholeRolls} step={0.2} color="var(--ink-orange)" label="Rolls so far" />
      </Mafs>
    {:else}
      <Mafs width={720} height={340} viewBox={{ x: chart.x, y: [-0.17 * chart.top, chart.top] }} preserveAspectRatio={false} label={chart.label}>
        {#each chart.heights as height (height)}
          <Line.Segment point1={[left + 0.085 * (right - left), height]} point2={[right, height]} color="var(--mafs-grid-color)" weight={1} />
          <Text x={left + 0.042 * (right - left)} y={height} latex={String(height)} />
        {/each}
        <Line.Segment point1={[left, 0]} point2={[right, 0]} color="var(--mafs-fg)" weight={1} />
        {#each chart.marks as mark (mark)}<Text x={mark} y={-0.115 * chart.top} latex={String(mark)} />{/each}

        {#if show === 'area'}
          <Polygon points={strip} color="none" fillColor="var(--ink-sun)" fillOpacity={0.55} />
          <Plot.OfX y={bell} color="var(--ink-sea)" weight={3} />
          {#each [edgeA, edgeB] as edge, i (i)}
            <Line.Segment point1={[edge, 0]} point2={[edge, bell(edge)]} color="var(--ink-orange)" weight={3} />
          {/each}
          <MovablePoint bind:x={edgeA} y={0} constrain={onAxis} step={0.05} color="var(--ink-orange)" label="First edge" />
          <MovablePoint bind:x={edgeB} y={0} constrain={onAxis} step={0.05} color="var(--ink-orange)" label="Second edge" />
        {:else if show === 'peak'}
          <Line.Segment point1={[left + 0.085 * (right - left), 1]} point2={[right, 1]} color="var(--ink-teal)" weight={2} svg={{ 'stroke-dasharray': '7 5' }} />
          <Plot.OfX y={curve} color="var(--ink-sea)" weight={3} />
          {@render sigmaHandle()}
        {:else if show === 'dice'}
          {#each totals as p, i (i)}
            <rect x={(n + i - 0.46) / n} y={0} width={0.92 / n} height={p * n} class="bar" />
          {/each}
          <Plot.OfX y={(x) => bell(x, 3.5, typicalMiss(n))} color="var(--ink-red)" weight={2.5} />
        {:else}
          {#each bins as { low, count } (low)}
            <rect x={mu + sigma * low} y={0} width={sigma * BIN} height={count / (DRAWS * BIN * sigma)} class="draws" />
          {/each}
          <Plot.OfX y={curve} color="var(--ink-sea)" weight={3} />
          <Line.Segment point1={[mu, 0]} point2={[mu, curve(mu)]} color="var(--ink-orange)" weight={3} />
          <Point x={moved} y={0} color="var(--ink-red)" />
          <MovablePoint bind:x={mu} y={curve(mu)} constrain={onTop} step={0.05} color="var(--ink-orange)" label="The middle of the bell, mu" />
          <Text x={mu} y={curve(mu) + 0.11} latex="\mu" color="var(--ink-orange-text)" size={18} />
          {@render sigmaHandle()}
        {/if}
      </Mafs>
    {/if}
  </div>

  {#if show === 'area'}
    <p class="axis">minutes late</p>
    <div class="readouts" role="status">
      {@render readout('chance', fmt(chance, 3))}
      {@render readout('width', fmt(to - from, 2))}
      {@render readout('average height', fmt(averageHeight, 3))}
    </div>
  {:else if show === 'peak'}
    <div class="readouts" role="status">
      {@render readout('sigma', fmt(sigma, 2))}
      {@render readout('height of the top', fmt(curve(0), 2))}
      {@render readout('area', fmt(areaUnder(curve, -9 * sigma, 9 * sigma), 2))}
    </div>
  {:else if show === 'settle'}
    <p class="axis">number of rolls</p>
    <div class="readouts" role="status">
      {@render readout('rolls', rolls.toLocaleString('en-US'))}
      {@render readout('average so far', fmt(averages[rolls - 1], 2))}
      {@render readout('typical miss', fmt(typicalMiss(rolls), 2))}
    </div>
    <button type="button" class="button plain" onclick={() => (runs = [...runs.slice(-11), roll()])}>Roll again</button>
  {:else if show === 'dice'}
    <p class="axis">average of the dice</p>
    <label class="slider"><span>{n} {n === 1 ? 'die' : 'dice'}</span><input type="range" min="1" max="20" bind:value={n} aria-label="How many dice" /></label>
    <div class="readouts" role="status">
      {@render readout('mean', '3.50')}
      {@render readout('standard deviation', fmt(typicalMiss(n), 2))}
    </div>
  {:else}
    <p>
      The red dot was drawn at <Tex math="z" /> = {fmt(draws[0], 2)}. Now it's at <Tex math={'\\sigma z+\\mu'} />, which is
      <span class="working">{fmt(sigma, 2)} × {fmt(draws[0], 2)} + {factor(mu, 2)} = <b>{fmt(moved, 2)}</b></span>.
    </p>
  {/if}
</div>

<style>
  .widget {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.9rem;
    justify-items: start;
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
    justify-self: stretch;
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  @media (max-width: 640px) {
    .stage :global(svg) { height: 250px; }
  }
  .bar { fill: var(--ink-sea); }
  .draws { fill: var(--ink-red); fill-opacity: 0.35; }
  .funnel { fill: var(--ink-sun); fill-opacity: 0.3; }
  .run {
    fill: none;
    stroke: var(--ink-sea);
    stroke-width: 2.5;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }
  .run.old { stroke-width: 1.25; stroke-opacity: 0.45; }

  .axis { justify-self: center; margin-top: -0.6rem; font-size: 0.875rem; color: var(--site-fg-muted); }
  .readouts { display: flex; flex-wrap: wrap; gap: 0.5rem clamp(1rem, 5vw, 2.5rem); }
  .readouts div { display: grid; }
  .readouts span { font-size: 0.875rem; color: var(--site-fg-muted); }
  strong { font-variant-numeric: tabular-nums; font-size: 1.6rem; line-height: 1.2; }
  .slider { display: grid; grid-template-columns: 5rem 1fr; align-items: center; justify-self: stretch; font-weight: 600; }
  .working { white-space: nowrap; }
</style>
