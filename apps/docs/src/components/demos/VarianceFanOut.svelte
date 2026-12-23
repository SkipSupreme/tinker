<script lang="ts">
  /**
   * Ten layers of random weights, on a scale where every gridline is another
   * hundred thousand times. One slider says how big the weights are. Everything
   * drawn comes from running the stack forward and then backward.
   */
  import { Mafs, Tex, Text, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { perLayer, sizesOf, WIDTH, type Bend } from './deep-stack';
  import { fmt } from './row-vectors';

  interface Props {
    /**
     * forward  how big the numbers are after each layer
     * back     the same for the slopes on their way back, with a bend between the layers
     * norm     both again, and a LayerNorm to switch on
     */
    show?: 'forward' | 'back' | 'norm';
  }
  let { show = 'forward' }: Props = $props();

  const LAYERS = 10;
  const BENDS: { bend: Bend; name: string }[] = [
    { bend: 'none', name: 'Nothing' },
    { bend: 'ReLU', name: 'ReLU' },
    { bend: 'tanh', name: 'tanh' },
  ];
  const ASKS = {
    forward: 'Slide until the numbers come out of layer 10 as big as they went in.',
    back: 'Find the setting that keeps both lines level with a ReLU. Then try tanh with big weights.',
    norm: 'Switch LayerNorm on. Then try to spoil it with the slider.',
  };

  /** The slider moves in powers of ten, from 0.01 to 1. */
  let power = $state({ forward: -1.6, back: -1, norm: -1.7 }[show]);
  let chosen = $state<Bend>('ReLU');
  let norm = $state(false);
  const spread = $derived(10 ** power);
  const bend = $derived<Bend>(show === 'forward' ? 'none' : show === 'norm' ? 'ReLU' : chosen);
  const sizes = $derived(sizesOf({ layers: LAYERS, spread, bend, norm }));

  const both = $derived(show !== 'forward');
  const lines = $derived([
    { ink: 'sea', name: 'numbers going forward', change: sizes.forward[LAYERS] / sizes.forward[0], each: perLayer(sizes.forward), sizes: sizes.forward },
    ...(both ? [{ ink: 'red', name: 'slopes coming back', change: sizes.backward[0], each: perLayer([...sizes.backward].reverse()), sizes: sizes.backward }] : []),
  ]);
  const isLevel = (change: number) => change > 0.5 && change < 2;

  const rounded = new Intl.NumberFormat('en-US', { notation: 'compact', compactDisplay: 'long', maximumSignificantDigits: 1 });
  const inWords = (change: number) =>
    isLevel(change) ? 'about the same size' : `${rounded.format(change > 1 ? change : 1 / change)} times ${change > 1 ? 'bigger' : 'smaller'}`;

  let stage = $state<HTMLDivElement>();
  /** Counts when the slider is let go, so sliding past it does not. */
  const look = () => show === 'forward' && isLevel(lines[0].change) && stage && celebrateCorrect(stage);

  // Drawing. A line that leaves the chart stops at its edge, and doesn't run through the numbers there.
  const inside = $props.id();
  let width = $state(740);
  const perPx = $derived(LAYERS / (width - 70));
  const xRange = $derived<Vec2>([-50 * perPx, LAYERS + 20 * perPx]);
  /** A phone gets a taller chart. Up and across have nothing to do with each other here, so nothing is distorted. */
  const tall = $derived(width < 480 ? 1.8 : 1);
  const height = (size: number) => Math.log10(size);
</script>

<div class="widget">
  <p class="try">{ASKS[show]}</p>

  {#if show === 'back'}
    <div class="chips" role="group" aria-label="What comes between the layers">
      <span>between the layers</span>
      {#each BENDS as { bend: one, name } (one)}
        <button type="button" aria-pressed={chosen === one} onclick={() => (chosen = one)}>{name}</button>
      {/each}
    </div>
  {:else if show === 'norm'}
    <div class="chips" role="group" aria-label="LayerNorm in front of every layer">
      <span>LayerNorm in front of every layer</span>
      <button type="button" aria-pressed={!norm} onclick={() => (norm = false)}>Off</button>
      <button type="button" aria-pressed={norm} onclick={() => (norm = true)}>On</button>
    </div>
  {/if}

  <div>
    <p class="caption"><span>up: how big they typically are</span><span>across: layer</span></p>
    <div class="stage" bind:this={stage} bind:clientWidth={width}>
      <Mafs width={740} height={300 * tall} viewBox={{ x: xRange, y: [-12.6, 11.4] }} preserveAspectRatio={false} label="How big the numbers are after each of ten layers{both ? ', and how big the slopes are on the way back' : ''}">
        {#each [-10, -5, 0, 5, 10] as y (y)}
          <path d="M0 {y}H{LAYERS}" class={y === 0 ? 'axis' : 'grid'} />
          <Text x={xRange[0] / 2} {y} latex={y === 0 ? '1' : `10^{${y}}`} size={14} />
        {/each}
        {#each [0, 2, 4, 6, 8, 10] as x (x)}
          <path d="M{x} -10V10" class="grid" />
          <Text {x} y={-11.6} latex={String(x)} size={14} />
        {/each}
        <clipPath id={inside}><rect x="-1" y="-10.4" width={LAYERS + 2} height="21" /></clipPath>
        {#each lines as { ink, sizes: line }, i (ink)}
          {@const isUnder = both && i === 0}
          {@const dot = isUnder ? 5.5 : 4}
          <path clip-path="url(#{inside})" d="M{line.map((size, l) => `${l} ${height(size)}`).join('L')}" class="line" class:under={isUnder} stroke="var(--ink-{ink})" />
          {#each line as size, l (l)}
            {#if Math.abs(height(size)) < 10.3}<ellipse cx={l} cy={height(size)} rx={dot * perPx} ry={(dot * 24) / (300 * tall * (width / 740))} fill="var(--ink-{ink})" />{/if}
          {/each}
        {/each}
      </Mafs>
    </div>
  </div>

  <div class="sliders">
    <label>
      <span>weights with <Tex math="\sigma" /> = {fmt(spread, 3)}</span>
      <input type="range" min="-2" max="0" step="0.02" bind:value={power} onchange={look} aria-label="Standard deviation of the weights" aria-valuetext={fmt(spread, 3)} />
    </label>
  </div>

  <dl role="status">
    {#each lines as { ink, name, change, each } (ink)}
      <div>
        <dt><i class={ink}></i>{name}</dt>
        <dd>{inWords(change)}</dd>
        {#if !norm}<dd class="each">× {fmt(each, 2)} at every layer</dd>{/if}
      </div>
    {/each}
  </dl>
  <p class="note">{WIDTH} numbers in every layer. The weights are random draws around 0.</p>
</div>

<style>
  /* One column that never asks how wide its content is. Safari measures that once and keeps the answer, even when the words change. */
  .widget {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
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
  .stage path { fill: none; vector-effect: non-scaling-stroke; }
  .grid { stroke: var(--mafs-grid-color); }
  .axis { stroke: var(--mafs-line-color); stroke-dasharray: 5 5; }
  .line { stroke-width: 2.5; stroke-linejoin: round; }
  /* Wide enough to show on both sides when the other line lies on top of it. */
  .under { stroke-width: 5.5; }

  .chips { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
  .chips span { flex-basis: 100%; }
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

  .sliders label { display: grid; grid-template-columns: 13rem 1fr; align-items: center; font-variant-numeric: tabular-nums; }

  dl { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; font-variant-numeric: tabular-nums; }
  dl div { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 1rem; align-items: baseline; }
  dd { font-weight: 700; text-align: right; }
  .each { grid-column: 2; font-weight: 400; font-size: 0.9rem; color: var(--site-fg-muted); }
  dt i { display: inline-block; width: 18px; height: 3px; margin-right: 0.6rem; border-radius: 2px; vertical-align: middle; }
  i.sea { background: var(--ink-sea); }
  i.red { background: var(--ink-red); }
  .note { font-size: 0.9rem; color: var(--site-fg-muted); }

  @media (max-width: 30rem) {
    .sliders label { grid-template-columns: 1fr; }
    dl div { grid-template-columns: minmax(0, 1fr); }
    dd, .each { grid-column: 1; padding-left: calc(18px + 0.6rem); text-align: left; }
  }
</style>
