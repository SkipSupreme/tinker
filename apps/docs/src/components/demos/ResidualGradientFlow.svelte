<script lang="ts">
  /**
   * Thirty layers with random weights, wired up in three ways. The numbers are run
   * forward and the slopes backward for real, and one slider says how big the weights are.
   */
  import { Mafs, Tex, Text, type Vec2 } from 'svelte-mafs';
  import { sizesOf, WIDTH } from './deep-stack';
  import { fmt } from './row-vectors';

  const LAYERS = 30;
  const WIRINGS = [
    { name: 'Layer after layer', math: 'x \\to F(x)', shortcut: false, norm: false },
    { name: 'With shortcuts', math: 'x \\to x + F(x)', shortcut: true, norm: false },
    { name: 'Shortcuts and LayerNorm', math: 'x \\to x + F(\\text{norm}(x))', shortcut: true, norm: true },
  ];

  let at = $state(0);
  /** The slider moves in powers of ten, from 0.01 to 0.5. */
  let power = $state(-1.3);
  const spread = $derived(10 ** power);
  const wiring = $derived(WIRINGS[at]);
  const sizes = $derived(sizesOf({ layers: LAYERS, spread, bend: 'ReLU', shortcut: wiring.shortcut, norm: wiring.norm }));
  const lines = $derived([
    { ink: 'sea', name: 'numbers going forward', change: sizes.forward[LAYERS] / sizes.forward[0], sizes: sizes.forward },
    { ink: 'red', name: 'slopes coming back', change: sizes.backward[0], sizes: sizes.backward },
  ]);

  const rounded = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 1 });
  /** How far a change is from none at all, in powers of ten. */
  const far = (change: number) => Math.abs(Math.log10(change));

  // Drawing. A line that leaves the chart stops at its edge, and doesn't run through the numbers there.
  const inside = $props.id();
  let width = $state(740);
  const perPx = $derived(LAYERS / (width - 70));
  const xRange = $derived<Vec2>([-50 * perPx, LAYERS + 20 * perPx]);
  /** A phone gets a taller chart. Up and across have nothing to do with each other here, so nothing is distorted. */
  const tall = $derived(width < 480 ? 1.8 : 1);
</script>

<div class="widget">
  <p class="try">Make the weights much too small, then much too big. Which wiring can take both?</p>

  <div class="chips" role="group" aria-label="How the layers are wired up">
    {#each WIRINGS as { name }, k (name)}
      <button type="button" aria-pressed={k === at} onclick={() => (at = k)}>{name}</button>
    {/each}
  </div>

  <div>
    <p class="caption"><span>every layer does <Tex math={wiring.math} /></span><span>up: how big they typically are, across: layer</span></p>
    <div class="stage" bind:clientWidth={width}>
      <Mafs width={740} height={320 * tall} viewBox={{ x: xRange, y: [-18.5, 17] }} preserveAspectRatio={false} label="How big the numbers are after each of thirty layers, and how big the slopes are on the way back">
        {#each [-15, -10, -5, 0, 5, 10, 15] as y (y)}
          <path d="M0 {y}H{LAYERS}" class={y === 0 ? 'axis' : 'grid'} />
          <Text x={xRange[0] / 2} {y} latex={y === 0 ? '1' : `10^{${y}}`} size={14} />
        {/each}
        {#each [0, 5, 10, 15, 20, 25, 30] as x (x)}
          <path d="M{x} -15V15" class="grid" />
          <Text {x} y={-17} latex={String(x)} size={14} />
        {/each}
        <clipPath id={inside}><rect x="0" y="-15" width={LAYERS} height="30" /></clipPath>
        {#each lines as { ink, sizes: line }, i (ink)}
          <path clip-path="url(#{inside})" d="M{line.map((size, l) => `${l} ${Math.log10(size)}`).join('L')}" class="line" class:under={i === 0} stroke="var(--ink-{ink})" />
        {/each}
      </Mafs>
    </div>
  </div>

  <div class="sliders">
    <label>
      <span>weights with <Tex math="\sigma" /> = {fmt(spread, 3)}</span>
      <input type="range" min="-2" max="-0.3" step="0.02" bind:value={power} aria-label="Standard deviation of the weights" aria-valuetext={fmt(spread, 3)} />
    </label>
  </div>

  <dl role="status">
    {#each lines as { ink, name, change } (ink)}
      <div>
        <dt><i class={ink}></i>{name}</dt>
        <dd>
          {#if far(change) < 0.5}
            about the same size
          {:else}
            {#if far(change) < 4}{rounded.format(10 ** far(change))}{:else}<Tex math={`10^{${Math.round(far(change))}}`} />{/if}
            times {change > 1 ? 'bigger' : 'smaller'}
          {/if}
        </dd>
      </div>
    {/each}
  </dl>
  <p class="note">{WIDTH} numbers in every layer, with a ReLU. The weights are random draws around 0, before any training.</p>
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

  .sliders label { display: grid; grid-template-columns: 13rem 1fr; align-items: center; font-variant-numeric: tabular-nums; }

  dl { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; }
  dl div { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 1rem; align-items: baseline; }
  dd { font-weight: 700; text-align: right; }
  dt i { display: inline-block; width: 18px; height: 3px; margin-right: 0.6rem; border-radius: 2px; vertical-align: middle; }
  i.sea { background: var(--ink-sea); }
  i.red { background: var(--ink-red); }
  .note { font-size: 0.9rem; color: var(--site-fg-muted); }

  @media (max-width: 30rem) {
    .sliders label { grid-template-columns: 1fr; }
    dl div { grid-template-columns: minmax(0, 1fr); }
    dd { padding-left: calc(18px + 0.6rem); text-align: left; }
  }
</style>
