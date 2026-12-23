<script lang="ts">
  import { Line, Mafs, MovablePoint, Plot, Tex, Text, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { mean } from './chance';
  import { clamp, fmt } from './row-vectors';

  interface Props {
    /**
     * product  multiply the chances of ten flips, and climb to the top
     * loss     take minus the log of each chance, average, and find the bottom
     */
    show?: 'product' | 'loss';
  }
  let { show = 'product' }: Props = $props();

  let flips = $state([...'HHTHHHTHHT']);
  /** The chance of heads we are trying out. */
  let p = $state(0.5);
  const heads = $derived(flips.filter((flip) => flip === 'H').length);
  const best = $derived(heads / flips.length);
  /** Flips that p says can't happen. */
  const unforeseen = $derived(p === 1 ? flips.length - heads : p === 0 ? heads : 0);

  /** What each flip had going for it, if the chance of heads is p. */
  const chances = (p: number) => flips.map((flip) => (flip === 'H' ? p : 1 - p));
  const product = (p: number) => chances(p).reduce((a, b) => a * b, 1);
  /** One flip that p calls impossible makes this infinite. */
  const loss = (p: number) => mean(chances(p).map((chance) => -Math.log(chance)));

  // The product is a few thousandths at most, so it is drawn as a share of its own highest value.
  const TOP = 2.6;
  const height = $derived(show === 'product' ? (p: number) => product(p) / product(best) : loss);
  const chart = $derived(show === 'product' ? { top: 1.1, marks: [{ at: 1, says: small(product(best)) }] } : { top: TOP, marks: [1, 2].map((at) => ({ at, says: String(at) })) });
  const onAxis = ([x]: Vec2): Vec2 => [clamp(Math.round(x * 100) / 100, 0, 1), 0];
  function small(chance: number): string {
    return chance === 1 ? '1' : chance.toFixed(5);
  }

  let found = $state(false);
  let stage: HTMLDivElement;
  $effect(() => {
    if (found || p !== best) return;
    found = true;
    celebrateCorrect(stage);
  });
  function turnOver(i: number) {
    flips[i] = flips[i] === 'H' ? 'T' : 'H';
    found = false;
  }
</script>

<div class="widget">
  <p class="try">
    {#if show === 'product'}
      Slide p until the orange line reaches the top of the hill. Then press a coin to turn it over, and find the new top.
    {:else}
      Slide p to the lowest point of the curve. Then slide it all the way to 1.
    {/if}
  </p>

  <div class="flips">
    {#each flips as flip, i (i)}
      <button type="button" class={flip === 'H' ? 'sea' : 'red'} aria-label="Flip {i + 1} came up {flip === 'H' ? 'heads' : 'tails'}. Turn it over." onclick={() => turnOver(i)}>
        <b>{flip}</b>
        <span>{#if show === 'product'}{fmt(chances(p)[i], 2)}{:else if chances(p)[i] === 0}∞{:else}{fmt(-Math.log(chances(p)[i]), 2)}{/if}</span>
      </button>
    {/each}
  </div>

  <div class="stage" bind:this={stage}>
    <Mafs width={720} height={320} viewBox={{ x: [-0.27, 1.06], y: [-0.17 * chart.top, chart.top] }} preserveAspectRatio={false} label={show === 'product' ? 'The chance of these ten flips, for every p' : 'The average surprise of these ten flips, for every p'}>
      {#each chart.marks as { at, says } (at)}
        <Line.Segment point1={[0, at]} point2={[1.06, at]} color="var(--mafs-grid-color)" weight={1} />
        <Text x={-0.137} y={at} latex={says} />
      {/each}
      <Text x={-0.137} y={0} latex="0" />
      <Line.Segment point1={[0, 0]} point2={[1.06, 0]} color="var(--mafs-fg)" weight={1} />
      {#each [0, 0.2, 0.4, 0.6, 0.8, 1] as mark (mark)}<Text x={mark} y={-0.115 * chart.top} latex={String(mark)} />{/each}
      {#if found}
        <Line.Segment point1={[best, 0]} point2={[best, chart.top]} color="var(--ink-teal)" weight={2} svg={{ 'stroke-dasharray': '7 5' }} />
      {/if}
      <Plot.OfX y={height} domain={[0, 1]} color="var(--ink-sea)" weight={3} />
      <Line.Segment point1={[p, 0]} point2={[p, Math.min(2 * chart.top, height(p))]} color="var(--ink-orange)" weight={3} />
      <MovablePoint bind:x={p} y={0} constrain={onAxis} step={0.01} color="var(--ink-orange)" label="The chance of heads, p" />
    </Mafs>
  </div>

  <div class="readouts">
    <div><span>chance of heads, <Tex math="p" /></span><strong>{fmt(p, 2)}</strong></div>
    {#if show === 'product'}
      <div><span>all ten multiplied</span><strong>{small(product(p))}</strong></div>
    {:else}
      <div><span>average of the ten, in nats</span><strong>{loss(p) === Infinity ? '∞' : fmt(loss(p), 3)}</strong></div>
    {/if}
  </div>

  <p role="status">
    {#if p === best}
      That's the {show === 'product' ? 'top' : 'bottom'}. {heads} of the 10 flips are heads, and p is {fmt(p, 2)}.
    {:else if unforeseen > 0}
      p = {p} says {p === 1 ? 'tails' : 'heads'} can't happen. It happened {unforeseen === 1 ? 'once' : `${unforeseen} times`}.
    {:else}
      {heads} of the 10 flips are heads.
    {/if}
  </p>
</div>

<style>
  .widget {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.9rem;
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
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }

  .flips { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.4rem; }
  @media (min-width: 640px) {
    .flips { grid-template-columns: repeat(10, minmax(0, 1fr)); }
  }
  @media (max-width: 640px) {
    .stage :global(svg) { height: 230px; }
  }
  button {
    display: grid;
    justify-items: center;
    padding: 0.3rem 0 0.4rem;
    border: 1.5px solid var(--ink);
    border-radius: var(--radius-md);
    background: var(--demo-card);
    color: var(--site-fg);
    line-height: 1.3;
    cursor: pointer;
  }
  button:hover { background: var(--demo-stage); }
  .sea { --ink: var(--ink-sea); --words: var(--ink-sea-text); }
  .red { --ink: var(--ink-red); --words: var(--ink-red-text); }
  button b { font-size: 1.15rem; color: var(--words); }
  button span { font-size: 0.875rem; font-variant-numeric: tabular-nums; }

  .readouts { display: flex; flex-wrap: wrap; gap: 0.5rem 2rem; }
  .readouts div { display: grid; }
  .readouts span { font-size: 0.875rem; color: var(--site-fg-muted); }
  strong { font-variant-numeric: tabular-nums; font-size: 1.6rem; line-height: 1.2; }
</style>
