<script lang="ts">
  /**
   * P has two hills and Q only gets one, so no Q is right. Which one is least
   * wrong depends on whose average you take. What each spot adds to that average
   * hangs under the curves in red, and stands up in gray where it takes some off.
   */
  import { Line, Mafs, MovablePoint, Plot, Polygon, Tex, type Constraint, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { clamp } from './row-vectors';
  import { BITS_PER_NAT } from './surprise';

  type Scorer = 'P' | 'Q';
  type Hill = readonly [middle: number, width: number];

  /** ln of a bell curve. Far from the middle, the curve itself is too small for a computer to tell from 0. */
  const lnBell = (x: number, [middle, width]: Hill): number => -(((x - middle) / width) ** 2) / 2 - Math.log(width * Math.sqrt(2 * Math.PI));
  function lnP(x: number): number {
    const [left, right] = [lnBell(x, [-2.2, 0.7]), lnBell(x, [2.2, 0.7])];
    const top = Math.max(left, right);
    return top + Math.log((Math.exp(left - top) + Math.exp(right - top)) / 2);
  }

  /** What the spot x adds to the average, in bits. */
  function adds(x: number, scorer: Scorer, hill: Hill): number {
    const [p, q] = [lnP(x), lnBell(x, hill)];
    return (scorer === 'P' ? Math.exp(p) * (p - q) : Math.exp(q) * (q - p)) * BITS_PER_NAT;
  }
  const FINE = 0.02;
  function divergence(scorer: Scorer, hill: Hill): number {
    let sum = 0;
    for (let i = -1500; i <= 1500; i++) sum += adds(i * FINE, scorer, hill);
    return sum * FINE;
  }

  /** The hill that costs least by each average, and what it costs. */
  const BEST: Record<Scorer, Hill> = { P: [0, 2.3], Q: [2.2, 0.7] };
  const LEAST: Record<Scorer, number> = { P: divergence('P', BEST.P), Q: divergence('Q', BEST.Q) };
  const CLOSE = 0.02;

  let middle = $state(0);
  let width = $state(1.5);
  let scorer = $state<Scorer>('P');
  const hill = $derived<Hill>([middle, width]);
  const cost = $derived(divergence(scorer, hill));
  const isBest = $derived(cost < LEAST[scorer] + CLOSE);
  let lowest = $state<Record<Scorer, number>>({ P: Infinity, Q: Infinity });
  const found = $derived({ P: lowest.P < LEAST.P + CLOSE, Q: lowest.Q < LEAST.Q + CLOSE });

  let stage: HTMLDivElement;
  $effect(() => {
    const wasFound = found[scorer];
    if (cost < lowest[scorer]) lowest[scorer] = cost;
    if (isBest && !wasFound) celebrateCorrect(stage);
  });

  function showBest(): void {
    const [m, w] = BEST[scorer];
    // Either hill is as good as the other. Take the nearer one.
    [middle, width] = [middle < 0 ? -m : m, w];
  }

  // Up is how likely. The cost hangs from a line of its own further down, on the same scale.
  const EDGE = 6;
  const HANG = -0.36;
  const [LOW, HIGH] = [-0.94, 0.78];
  const TALL = 410;
  const SPOTS = Array.from({ length: 241 }, (_, i) => (i - 120) / 20);
  const hanging = $derived(SPOTS.map((x): Vec2 => [x, adds(x, scorer, hill)]));
  const below = $derived(hanging.map(([x, y]): Vec2 => [x, HANG - Math.max(0, y)]));
  const above = $derived(hanging.map(([x, y]): Vec2 => [x, HANG - Math.min(0, y)]));
  const closed = (points: Vec2[], floor: number): Vec2[] => [[-EDGE, floor], ...points, [EDGE, floor]];

  const p = (x: number): number => Math.exp(lnP(x));
  const q = (x: number): number => Math.exp(lnBell(x, hill));
  const snap = (x: number): number => Math.round(x * 20) / 20;
  const toMiddle: Constraint = ([x]) => [clamp(snap(x), -3, 3), q(middle)];
  const toWidth: Constraint = ([x]) => [middle + clamp(snap(x - middle), 0.6, 2.6), q(middle + width)];
</script>

<div class="widget">
  <p class="try">
    <Tex math="P" /> has two hills and <Tex math="Q" /> only gets one. Drag it until it costs as few bits as you can manage. Then change the average and do it again.
  </p>

  <div class="tabs" role="group" aria-label="Whose average">
    {#each ['P', 'Q'] as const as who (who)}
      <button type="button" class="tab" aria-pressed={who === scorer} onclick={() => (scorer = who)}>
        <Tex math={who === 'P' ? 'D(P \\| Q)' : 'D(Q \\| P)'} />
        <span>{who === 'P' ? 'average over what happens' : 'average over what Q expects'}</span>
        {#if found[who]}<span class="tick">✓<span class="sr-only">found the best</span></span>{/if}
      </button>
    {/each}
  </div>

  <div class="stage" bind:this={stage} style:--tall="{TALL}px">
    <Mafs
      width={640}
      height={TALL}
      viewBox={{ x: [-EDGE, EDGE], y: [LOW, HIGH] }}
      preserveAspectRatio={false}
      label="P with two hills, Q with one, and under them what each spot costs"
    >
      <Polygon points={closed(below, HANG)} weight={0} fillColor="var(--ink-red)" fillOpacity={0.9} />
      <Polygon points={closed(above, HANG)} weight={0} fillColor="var(--site-fg-muted)" fillOpacity={0.45} />
      <Line.Segment point1={[-EDGE, HANG]} point2={[EDGE, HANG]} color="var(--mafs-fg)" weight={1} />
      <Line.Segment point1={[-EDGE, 0]} point2={[EDGE, 0]} color="var(--mafs-fg)" weight={1} />
      <Polygon points={closed(SPOTS.map((x): Vec2 => [x, p(x)]), 0)} weight={0} fillColor="var(--ink-teal)" fillOpacity={0.18} />
      <Plot.OfX y={p} domain={[-EDGE, EDGE]} color="var(--ink-teal)" weight={3} />
      <Plot.OfX y={q} domain={[-EDGE, EDGE]} color="var(--ink-sea)" weight={3} />
      <MovablePoint bind:x={middle} y={q(middle)} color="var(--ink-sea)" step={0.05} constrain={toMiddle} label="Middle of Q" />
      <MovablePoint bind:x={() => middle + width, (x) => (width = x - middle)} y={q(middle + width)} color="var(--ink-sea)" step={0.05} constrain={toWidth} label="Width of Q" />
    </Mafs>
  </div>
  <ul class="legend">
    <li><i style:background="var(--ink-teal)"></i><Tex math="P" />, what happens</li>
    <li><i style:background="var(--ink-sea)"></i><Tex math="Q" />, your model</li>
    <li><i class="block" style:background="var(--ink-red)"></i>what it costs</li>
    <li><i class="block" style:background="color-mix(in srgb, var(--site-fg-muted) 45%, transparent)"></i>what it saves</li>
  </ul>

  <div class="bottom">
    <p class="says" role="status">
      <strong>{cost.toFixed(2)} bits.</strong>
      {#if isBest && scorer === 'P'}That's as low as it goes. Q covers both hills, and the valley where nothing happens.
      {:else if isBest}That's as low as it goes. Q picks one hill and never mentions the other.
      {:else}Your best so far is {Math.min(cost, lowest[scorer]).toFixed(2)} bits.{/if}
    </p>
    <button type="button" class="button quiet" disabled={isBest} onclick={showBest}>Show me the best</button>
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
  .widget > * { min-width: 0; }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }

  .tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; }
  .tab {
    position: relative;
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 0.1rem;
    min-height: 44px;
    padding: 0.5rem 0.6rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--demo-card);
    color: var(--site-fg);
    font-size: 0.875rem;
    line-height: 1.3;
    cursor: pointer;
  }
  .tab[aria-pressed='true'] { border-color: var(--site-fg); background: var(--site-fg); color: var(--site-bg); }
  .tick { position: absolute; top: 0.4rem; right: 0.6rem; font-weight: 700; }

  .stage { overflow: hidden; border-radius: var(--radius-lg); background: var(--demo-stage); }
  .stage :global(svg) { width: 100%; height: var(--tall); }
  .legend { display: flex; flex-wrap: wrap; gap: 0.15rem 1.25rem; margin: 0; padding: 0; list-style: none; font-size: 0.875rem; }
  .legend li { display: flex; align-items: center; margin: 0; }
  .legend i { width: 1rem; height: 3px; margin-right: 0.45rem; border-radius: 2px; }
  .legend .block { height: 0.7rem; }

  .bottom { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.25rem 1.5rem; }
  .says { flex: 1 1 16rem; min-height: 3.2em; font-variant-numeric: tabular-nums; }
</style>
