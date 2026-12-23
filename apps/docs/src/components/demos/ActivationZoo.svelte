<script lang="ts">
  /**
   * The functions that go between layers. Each one with its slope underneath,
   * what eight of those slopes multiply to, the GELU taken apart, and a curve
   * built from nothing but ReLUs.
   */
  import { untrack } from 'svelte';
  import { Line, Mafs, MovablePoint, Plot, Point, Polygon, Tex, Text, type Vec2 } from 'svelte-mafs';
  import { areaUnder, bell } from './chance';
  import { clamp, fmt, tenths } from './row-vectors';

  type Kind = 'ReLU' | 'sigmoid' | 'tanh' | 'GELU';
  interface Props {
    /**
     * slope  a point to drag along the curve, and the slope at every z below it
     * deep   what is left after multiplying one slope per layer, eight layers deep
     * gelu   the share of the bell curve to the left of z, times z
     * bends  a wiggly curve drawn with as many ReLUs as you like
     */
    show?: 'slope' | 'deep' | 'gelu' | 'bends';
    /** Which ones to choose from. The first one shows. */
    kinds?: Kind[];
  }
  let { show = 'slope', kinds = ['ReLU', 'sigmoid', 'tanh', 'GELU'] }: Props = $props();

  const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
  /** The share of the bell curve to the left of z. */
  const share = (z: number) => 0.5 + areaUnder(bell, 0, z);
  const KINDS: Record<Kind, { f: (z: number) => number; slope: (z: number) => number }> = {
    ReLU: { f: (z) => Math.max(0, z), slope: (z) => (z > 0 ? 1 : 0) },
    sigmoid: { f: sigmoid, slope: (z) => sigmoid(z) * (1 - sigmoid(z)) },
    tanh: { f: Math.tanh, slope: (z) => 1 - Math.tanh(z) ** 2 },
    GELU: { f: (z) => z * share(z), slope: (z) => share(z) + z * bell(z) },
  };

  let kind = $state(untrack(() => kinds[0]));
  const { f, slope } = $derived(KINDS[kind]);
  let z = $state(untrack(() => ({ slope: -3, deep: 0, gelu: 1, bends: 0 })[show]));

  // slope and gelu
  const WIDE: Vec2 = [-4.4, 4.4];
  const reach = $derived<Vec2>(show === 'gelu' ? [-3.5, 3] : [-4, 4]);
  const along = (curve: (z: number) => number) => ([at]: Vec2): Vec2 => {
    const next = clamp(tenths(at), ...reach);
    return [next, curve(next)];
  };
  const corner = $derived(kind === 'ReLU' && z === 0);
  /** ReLU and GELU keep climbing. The other two stay between -1 and 1, and on their own they get a closer look. */
  const paperFor = $derived<{ y: Vec2; heights: number[]; under: number }>(
    kinds.some((k) => k === 'ReLU' || k === 'GELU') ? { y: [-1.3, 4.5], heights: [-1, 1, 2, 3, 4], under: -0.55 } : { y: [-1.35, 1.6], heights: [-1, 1], under: -0.25 },
  );
  const shaded = $derived.by((): Vec2[] => {
    const edge = Array.from({ length: 61 }, (_, k) => WIDE[0] + (k / 60) * (z - WIDE[0]));
    return [[WIDE[0], 0], ...edge.map((x): Vec2 => [x, bell(x)]), [z, 0]];
  });

  // deep
  const LAYERS = [1, 2, 3, 4, 5, 6, 7, 8];
  const left = $derived(LAYERS.map((n) => slope(z) ** n));
  /** Three digits after the zeros, however many zeros there are. */
  function small(v: number): string {
    if (v === 0 || v > 0.9995) return fmt(v, 0);
    return v < 1e-6 ? '< 0.000001' : v.toFixed(2 - Math.floor(Math.log10(v)));
  }

  // bends
  const TARGET_X: Vec2 = [0, 10];
  const target = (x: number) => 1.5 * Math.sin(0.75 * x) + 0.4 * Math.sin(2.2 * x + 0.6) + 0.08 * x;
  let neurons = $state(3);
  /** One ReLU per piece. Each one starts where the last piece ends and changes the slope from there on. */
  const joints = $derived(Array.from({ length: neurons + 1 }, (_, k): Vec2 => [(10 * k) / neurons, target((10 * k) / neurons)]));
  const miss = $derived.by(() => {
    let worst = 0;
    for (let k = 0; k <= 1000; k++) {
      const x = k / 100;
      const at = Math.min(neurons - 1, Math.floor((x * neurons) / 10));
      const [[x0, y0], [x1, y1]] = [joints[at], joints[at + 1]];
      worst = Math.max(worst, Math.abs(target(x) - (y0 + ((x - x0) * (y1 - y0)) / (x1 - x0))));
    }
    return worst;
  });

  const ASKS = {
    slope: 'Drag the point along the curve and watch its slope.',
    deep: 'Every layer multiplies by its slope. Move the slider and look for a z where all eight bars stay long.',
    gelu: 'Drag the point on the bell curve. The shaded share decides how much of z gets through.',
    bends: 'The gray curve is the target. Add ReLU neurons and watch the straight pieces close in on it.',
  };
</script>

{#snippet line(from: Vec2, to: Vec2, faint = false)}
  <Line.Segment point1={from} point2={to} color={faint ? 'var(--mafs-grid-color)' : 'var(--mafs-line-color)'} weight={1} />
{/snippet}

<!-- A line at every whole z, a line at each of these heights, and the two axes. -->
{#snippet paper(y: Vec2, heights: number[], named: number[] = heights, places = 0)}
  {#each [-4, -3, -2, -1, 1, 2, 3, 4] as at (at)}{@render line([at, y[0]], [at, y[1]], true)}{/each}
  {#each heights as at (at)}{@render line([WIDE[0], at], [WIDE[1], at], true)}{/each}
  {@render line([WIDE[0], 0], [WIDE[1], 0])}
  {@render line([0, y[0]], [0, y[1]])}
  {#each named as at (at)}<Text x={-0.46} y={at} latex={fmt(at, places)} size={14} />{/each}
{/snippet}

{#snippet guide(from: number, to: number)}
  <Line.Segment point1={[z, from]} point2={[z, to]} color="var(--site-fg-muted)" weight={1.5} svg={{ 'stroke-dasharray': '4 4' }} />
{/snippet}

{#snippet hole(at: Vec2, ink: string)}
  <Point x={at[0]} y={at[1]} color="var(--demo-stage)" svg={{ stroke: ink, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }} />
{/snippet}

<div class="widget">
  <p class="try">{ASKS[show]}</p>

  {#if (show === 'slope' || show === 'deep') && kinds.length > 1}
    <div class="chips" role="group" aria-label="Activation function">
      {#each kinds as k (k)}
        <button type="button" aria-pressed={kind === k} onclick={() => (kind = k)}>{k}</button>
      {/each}
    </div>
  {/if}

  {#if show === 'slope'}
    <div>
      <p class="caption"><span>what comes out</span><span class="sea">{kind}({fmt(z)}) = {fmt(f(z), 3)}</span></p>
      <div class="stage tall">
        <Mafs width={680} height={250} viewBox={{ x: WIDE, y: paperFor.y }} preserveAspectRatio={false} label="{kind}, with its tangent line at the point">
          {@render paper(paperFor.y, paperFor.heights)}
          {#each [-4, -2, 2, 4] as at (at)}<Text x={at} y={paperFor.under} latex={String(at)} size={14} />{/each}
          {@render guide(f(z), paperFor.y[0])}
          {#if kind === 'ReLU'}
            <Line.Segment point1={[WIDE[0], 0]} point2={[0, 0]} color="var(--ink-sea)" weight={3} />
            <Line.Segment point1={[0, 0]} point2={[4.5, 4.5]} color="var(--ink-sea)" weight={3} />
          {:else}
            <Plot.OfX y={f} color="var(--ink-sea)" weight={3} />
          {/if}
          {#if !corner}<Line.ThroughPoints point1={[z, f(z)]} point2={[z + 1, f(z) + slope(z)]} color="var(--ink-orange)" weight={2} />{/if}
          <MovablePoint bind:x={z} y={f(z)} constrain={along(f)} color="var(--ink-orange)" label="Point on the curve" />
        </Mafs>
      </div>
    </div>
    <div>
      <p class="caption"><span>its slope</span><span class="red" aria-live="polite">{corner ? 'a corner, so no slope' : `slope at ${fmt(z)} = ${fmt(slope(z), 3)}`}</span></p>
      <div class="stage">
        <Mafs width={680} height={180} viewBox={{ x: WIDE, y: [-0.3, 1.35] }} preserveAspectRatio={false} label="The slope of {kind} at every z">
          {@render paper([-0.3, 1.35], [0.25, 0.5, 0.75, 1], [0.5, 1], 1)}
          {@render guide(1.35, corner ? -0.3 : slope(z))}
          {#if kind === 'ReLU'}
            <Line.Segment point1={[WIDE[0], 0]} point2={[0, 0]} color="var(--ink-red)" weight={3} />
            <Line.Segment point1={[0, 1]} point2={[WIDE[1], 1]} color="var(--ink-red)" weight={3} />
            {@render hole([0, 0], 'var(--ink-red)')}
            {@render hole([0, 1], 'var(--ink-red)')}
          {:else}
            <Plot.OfX y={slope} color="var(--ink-red)" weight={3} />
          {/if}
          {#if !corner}<Point x={z} y={slope(z)} color="var(--ink-red)" />{/if}
        </Mafs>
      </div>
    </div>
  {:else if show === 'deep'}
    <label class="slider">
      <span>every layer gets <Tex math="z" /> = <b>{fmt(z)}</b></span>
      <input type="range" min="-4" max="4" step="0.1" bind:value={z} aria-label="z in every layer" />
    </label>
    <ol class="bars">
      {#each left as v, k (k)}
        <li>
          <span>{k + 1} {k ? 'layers' : 'layer'}</span>
          <span class="track"><i style:width="{100 * v}%"></i></span>
          <b>{small(v)}</b>
        </li>
      {/each}
    </ol>
    <p class="status" role="status">
      {#if kind === 'ReLU'}
        {z > 0 ? 'The slope is 1. Multiply by 1 as often as you like and nothing gets lost.' : 'The slope is 0, so nothing gets through at all. This neuron is switched off.'}
      {:else if z === 0}
        The slope of the {kind} is {fmt(slope(0), kind === 'tanh' ? 0 : 2)} here. That's as steep as it gets.
      {:else}
        The slope of the {kind} is {fmt(slope(z), 3)} here.
      {/if}
    </p>
  {:else if show === 'gelu'}
    <div>
      <p class="caption"><span>how much of the bell curve is shaded</span><span class="sea"><Tex math="\Phi(z)" /> = {fmt(share(z), 4)}</span></p>
      <div class="stage">
        <Mafs width={680} height={200} viewBox={{ x: WIDE, y: [-0.06, 0.46] }} preserveAspectRatio={false} label="The bell curve, shaded to the left of z">
          {@render paper([-0.06, 0.46], [0.2, 0.4], [])}
          <Polygon points={shaded} color="none" fillColor="var(--ink-sea)" fillOpacity={0.3} />
          <Plot.OfX y={bell} color="var(--site-fg)" weight={2} />
          {@render guide(bell(z), -0.06)}
          <MovablePoint bind:x={z} y={bell(z)} constrain={along(bell)} color="var(--ink-orange)" label="z, on the bell curve" />
        </Mafs>
      </div>
    </div>
    <div>
      <p class="caption"><span>GELU, and ReLU dashed</span><span class="sea">{fmt(z)} × {fmt(share(z), 4)} = {fmt(KINDS.GELU.f(z), 4)}</span></p>
      <div class="stage tall">
        <Mafs width={680} height={250} viewBox={{ x: WIDE, y: [-0.75, 3.3] }} preserveAspectRatio={false} label="GELU against ReLU">
          {@render paper([-0.75, 3.3], [1, 2, 3])}
          {#each [-3, -2, -1, 1, 2, 3] as at (at)}<Text x={at} y={-0.45} latex={String(at)} size={14} />{/each}
          {@render guide(3.3, KINDS.GELU.f(z))}
          <Line.Segment point1={[WIDE[0], 0]} point2={[0, 0]} color="var(--site-fg-muted)" weight={2} svg={{ 'stroke-dasharray': '6 5' }} />
          <Line.Segment point1={[0, 0]} point2={[3.4, 3.4]} color="var(--site-fg-muted)" weight={2} svg={{ 'stroke-dasharray': '6 5' }} />
          <Plot.OfX y={KINDS.GELU.f} color="var(--ink-sea)" weight={3} />
          <Point x={z} y={KINDS.GELU.f(z)} color="var(--ink-sea)" />
        </Mafs>
      </div>
    </div>
  {:else}
    <div class="stage tall">
      <Mafs width={680} height={280} viewBox={{ x: [-0.3, 10.3], y: [-1.35, 2.55] }} preserveAspectRatio={false} label="A wavy curve and the straight pieces that follow it">
        <Plot.OfX y={target} domain={TARGET_X} color="var(--site-fg-muted)" weight={5} opacity={0.45} />
        {#each joints.slice(1) as to, k (k)}<Line.Segment point1={joints[k]} point2={to} color="var(--ink-sea)" weight={2.5} />{/each}
        {#each joints.slice(0, -1) as [x, y], k (k)}<Point {x} {y} color="var(--ink-sea)" />{/each}
      </Mafs>
    </div>
    <label class="slider">
      <span>ReLU neurons: <b>{neurons}</b></span>
      <input type="range" min="1" max="24" bind:value={neurons} aria-label="ReLU neurons" />
    </label>
    <p class="status" role="status">
      {neurons === 1 ? '1 straight piece' : `${neurons} straight pieces`}, made from {3 * neurons + 1} numbers. At its worst it misses by {fmt(miss, 2)}.
    </p>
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
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  /* These charts draw to whatever size they are given, so a phone gets taller ones. */
  @media (max-width: 640px) {
    .stage :global(svg) { height: 130px; }
    .stage.tall :global(svg) { height: 190px; }
  }

  .caption {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 0 1rem;
    margin-bottom: 0.35rem;
    font-variant-numeric: tabular-nums;
  }
  /* Always two lines. If it only wrapped now and then, the chart would jump under your finger. */
  @media (max-width: 640px) {
    .caption { flex-direction: column; }
  }
  .sea, .red { font-weight: 700; }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }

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

  .slider { display: grid; gap: 0 1.5rem; align-items: center; font-variant-numeric: tabular-nums; }
  @media (min-width: 640px) {
    .slider { grid-template-columns: 13rem 1fr; }
  }

  .bars { display: grid; grid-template-columns: auto 1fr auto; gap: 0.35rem 0.75rem; margin: 0; padding: 0; list-style: none; font-variant-numeric: tabular-nums; }
  .bars li { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; margin: 0; }
  .bars b { min-width: 6.2rem; }
  .track { height: 1.1rem; border-radius: var(--radius-sm); background: color-mix(in srgb, var(--site-fg) 8%, transparent); }
  .track i { display: block; height: 100%; border-radius: var(--radius-sm); background: var(--ink-red); }

  .status { min-height: 2.75rem; }
</style>
