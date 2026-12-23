<script lang="ts">
  /**
   * How long a trained recurrent network holds on to something. Swap one letter in a line
   * it reads and watch how much of the difference is left in its memory at every later
   * letter. Or see the average of that, next to a dial that keeps the same share each time.
   */
  import { Mafs, Point, Tex, Text } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { VOCAB, encode } from '../../lib/m18/text';
  import Letter from '../m14/Letter.svelte';
  import { percent } from '../m14/letters';
  import { KEPT, readAll } from '../m14/rnn';

  interface Props {
    show?: 'swap' | 'factor';
  }
  let { show = 'factor' }: Props = $props();

  // swap. The lines are Prospero's, from the part of the plays the network never saw.
  const LINE = encode('Canst thou remember\nA time before we came unto this cell?');
  /** It reads on for ten more letters, so there's something to see after the last one too. */
  const LATER = 10;
  const READ = [...LINE, ...encode('\nI do not ')];
  const plain = readAll(READ);
  let swapped = $state(8);
  /** Common letters, so that what gets swapped in is nothing special. */
  const other = $derived(encode('etaoinshr'.replace(VOCAB[LINE[swapped]], ''))[swapped % 8]);
  const readNow = $derived(READ.map((id, i) => (i === swapped ? other : id)));
  const apart = $derived.by(() => {
    const changed = readAll(readNow);
    const far = plain.map((h, t) => Math.hypot(...h.map((value, j) => value - changed[t][j])));
    return far.map((d) => d / far[swapped]);
  });
  const later = $derived(Array.from({ length: LATER }, (_, n) => apart[swapped + n + 1]));
  /** Right after the swap the difference can grow before it fades. */
  const tallest = $derived(Math.max(1, ...later));

  function press(event: MouseEvent): void {
    const i = (event.target as HTMLElement).dataset.i;
    if (i) swapped = Number(i);
  }

  // factor
  let factor = $state(0.95);
  let stage = $state<HTMLElement>();
  const fits = $derived(factor > 0.655 && factor < 0.705);
  let found = false;
  /** Runs when they let go of the dial. Sliding past the right spot doesn't count. */
  function settle(): void {
    if (!fits || found || !stage) return;
    found = true;
    celebrateCorrect(stage);
  }

  /** Two digits that aren't 0, however small it is. */
  const short = (x: number): string => x.toFixed(Math.max(0, 1 - Math.floor(Math.log10(x))));

  let width = $state(690);
  // The numbers on the axes need the same room on a phone as on a desk: 50 px on the left, 14 on the right.
  const perPx = $derived(20 / (width - 64));
  const TOP = 1.3;
  /** Above 1 the curve leaves through the top, so that's where it ends. */
  const last = $derived(factor > 1 ? Math.min(20, Math.log(TOP) / Math.log(factor)) : 20);
  const curve = $derived(`M${Array.from({ length: 101 }, (_, i) => (last * i) / 100).map((n) => `${n} ${factor ** n}`).join('L')}`);
</script>

<div class="widget">
  {#if show === 'swap'}
    <p class="try">One letter here got swapped. The shading is how different the network's memory still is. Swap another one. How long before it has forgotten?</p>
    <!-- The slider does the same for a keyboard. -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="line" onclick={press} aria-hidden="true">{#each readNow.slice(0, LINE.length) as id, i (i)}<span data-i={i} class={{ swapped: i === swapped }} style:--left="{i > swapped ? (100 * Math.min(1, apart[i])).toFixed(1) : 0}%">{VOCAB[id]}</span>{/each}</div>
    <input type="range" min="0" max={LINE.length - 1} bind:value={swapped} aria-label="Which letter to swap" />
    <p role="status">
      It read <Letter is={VOCAB[other]} /> instead of <Letter is={VOCAB[LINE[swapped]]} />. Five letters later, {percent(later[4])} of the difference is left. Ten letters later, it's {percent(later[9])}.
    </p>
    <div class="later" role="img" aria-label="How much of the difference is left 1 to 10 letters later: {later.map(percent).join(', ')}">
      {#each later as share, n (n)}
        <span><i style:height="{(100 * share) / tallest}%"><small>{share < 0.01 ? '<1' : Math.round(100 * share)}%</small></i><b>{n + 1}</b></span>
      {/each}
    </div>
    <p class="caption">letters later</p>
  {:else}
    <p class="try">The blue dots are what our network keeps, on average. Turn the dial until the orange curve runs through them.</p>
    <div class="stage" bind:this={stage} bind:clientWidth={width}>
      <Mafs width={740} height={width < 480 ? 420 : 320} viewBox={{ x: [-50 * perPx, 20 + 14 * perPx], y: [-0.2, TOP] }} preserveAspectRatio={false} label="How much of a nudge is left, 0 to 20 letters later">
        <path d="{[0.25, 0.5, 0.75, 1].map((y) => `M0 ${y}H20`).join('')}{[5, 10, 15, 20].map((x) => `M${x} 0V${TOP}`).join('')}" class="grid" />
        <path d="M0 0V{TOP}M0 0H20" class="axis" />
        {#each [5, 10, 15, 20] as x (x)}<Text {x} y={-0.09} latex={`${x}`} size={14} />{/each}
        {#each [0.5, 1] as y (y)}<Text x={-26 * perPx} {y} latex={`${100 * y}\\%`} size={14} />{/each}
        <path d={curve} class="mine" />
        {#each KEPT as share, n (n)}<Point x={n} y={share} color="var(--ink-sea)" />{/each}
      </Mafs>
    </div>
    <p class="caption">letters later</p>
    <label class="dial">
      <span>Every letter keeps <span class="value">{Math.round(100 * factor)}%</span></span>
      <input type="range" min="0.5" max="1.1" step="0.01" bind:value={factor} onchange={settle} />
    </label>
    <p role="status">
      {#if factor > 1}
        After 20 letters the nudge is <Tex math={`${factor.toFixed(2)}^{20} \\approx ${short(factor ** 20)}`} /> times as big, and it keeps growing.
      {:else if factor === 1}
        Nothing gets lost and nothing grows. There's no room on either side of that.
      {:else}
        After 20 letters, <Tex math={`${factor.toFixed(2)}^{20} \\approx ${short(factor ** 20)}`} /> of the nudge is left.
        {#if fits}That's close to what our network does. It loses about a third at every letter.{/if}
      {/if}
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
  .widget > * { min-width: 0; }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .caption { margin-top: -0.6rem; font-size: 0.875rem; text-align: center; color: var(--site-fg-muted); }
  .stage { border-radius: var(--radius-lg); background: var(--demo-stage); }

  .line { padding: 0.7rem 0.9rem; border-radius: var(--radius-lg); background: var(--demo-stage); font-family: var(--font-mono); font-size: 1.25rem; line-height: 2; white-space: pre-wrap; cursor: pointer; }
  .line span { padding: 0.25em 0; background: color-mix(in srgb, var(--ink-red) calc(0.55 * var(--left)), transparent); }
  .line .swapped { border-radius: 3px; background: var(--ink-orange-text); color: var(--on-ink); font-weight: 700; }

  .later { display: flex; box-sizing: border-box; height: 9rem; }
  .later span { display: grid; grid-template-rows: minmax(0, 1fr) 1.5rem; flex: 1; align-items: end; justify-items: center; }
  .later i { position: relative; width: 70%; min-height: 1px; border-radius: 3px 3px 0 0; background: var(--ink-red); }
  .later small { position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); font-style: normal; font-size: 0.75rem; line-height: 1.5; font-variant-numeric: tabular-nums; }
  .later b { font-weight: 400; font-variant-numeric: tabular-nums; }

  .stage path { fill: none; vector-effect: non-scaling-stroke; }
  .grid { stroke: var(--mafs-grid-color); }
  .axis { stroke: var(--site-fg-muted); stroke-width: 1.5; }
  .mine { stroke: var(--ink-orange); stroke-width: 3; }
  .dial { display: grid; font-weight: 600; }
  .dial > span { display: flex; justify-content: space-between; }
  .value { font-weight: 400; font-variant-numeric: tabular-nums; }
</style>
