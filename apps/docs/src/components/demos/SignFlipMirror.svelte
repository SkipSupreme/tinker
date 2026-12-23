<script lang="ts">
  /**
   * Zero as a mirror.
   *   <SignFlipMirror />        drag a number and watch its opposite
   *   <SignFlipMirror flips />  multiply by −1 again and again, and count
   */
  import { cubicOut } from 'svelte/easing';
  import { prefersReducedMotion, Tween } from 'svelte/motion';
  import { Line, Mafs, MovablePoint, Point, Tex, Text } from 'svelte-mafs';
  import { inBrackets, spoken } from './algebra';

  interface Props {
    start?: number;
    /** Show the × (−1) button and count the presses. */
    flips?: boolean;
  }
  let { start = 3, flips = false }: Props = $props();

  const REACH = 6;
  const PAD = 0.9;
  // Up and down is in screen px, so labels keep their distance from the line.
  const ABOVE = 58;
  const BELOW = 44;
  const AXIS = 'var(--site-fg-muted)';
  const ticks = Array.from({ length: 2 * REACH + 1 }, (_, i) => i - REACH);

  /** The number they started from, before any flips. */
  let first = $state(start);
  let count = $state(0);
  /** 0 until the page has measured it. */
  let measured = $state(0);
  const width = $derived(measured || 640);
  /** How much of the number line one screen px covers. */
  const px = $derived((2 * REACH + 2 * PAD) / width);
  // The picture in the page's HTML can end up on any screen, so it's labelled for a phone.
  const labelEvery = $derived((measured || 320) / (2 * REACH + 2 * PAD) >= 26 ? 1 : 2);

  // Adding 0 turns −0 into 0.
  const value = $derived((count % 2 === 0 ? first : -first) + 0);
  const dot = new Tween(start, { duration: 480, easing: cubicOut });

  function place(x: number) {
    first = x;
    count = 0;
    dot.set(x, { duration: 0 });
  }
  function flip() {
    count += 1;
    dot.set(value, prefersReducedMotion.current ? { duration: 0 } : {});
  }

  // Whole numbers keep the product short. The mirror alone can take tenths.
  const stopsPerStep = $derived(flips ? 1 : 10);
  const constrain = ([x]: readonly [number, number]): [number, number] => [
    Math.min(REACH, Math.max(-REACH, Math.round(x * stopsPerStep) / stopsPerStep)) + 0,
    0,
  ];

  // Close to zero, the two labels stop short of the mirror and of each other.
  const labelAt = (x: number) => Math.sign(x) * Math.max(Math.abs(x), 32 * px);

  const MOST_FACTORS = 3;
  const factors = $derived(count <= MOST_FACTORS ? '(-1) \\times '.repeat(count) : '(-1) \\times \\cdots \\times (-1) \\times ');
  const steps = (n: number) => `${Math.abs(n)} ${Math.abs(n) === 1 ? 'step' : 'steps'}`;
  /** What the dot says to a screen reader, which hears about the mirror this way. */
  const says = $derived(flips ? spoken(value) : value === 0 ? 'zero, its own opposite' : `${spoken(value)}, and its opposite is ${spoken(-value)}`);
</script>

<div class="widget">
  <p class="try">{flips ? 'Press the button a few times and keep an eye on which side you land.' : 'Drag the orange dot across zero.'}</p>

  <div class="stage" bind:clientWidth={measured}>
    <Mafs
      {width}
      height={ABOVE + BELOW}
      viewBox={{ x: [-REACH - PAD, REACH + PAD], y: [-BELOW, ABOVE] }}
      preserveAspectRatio={false}
      label="Number line with a mirror at zero"
    >
      <Line.Segment point1={[-REACH - PAD, 0]} point2={[REACH + PAD, 0]} color={AXIS} weight={1.5} />
      {#each ticks as t (t)}
        <Line.Segment point1={[t, -5]} point2={[t, 5]} color={AXIS} weight={1.25} />
        {#if t % labelEvery === 0}
          <Text x={t} y={-31} latex={String(t)} size={14} color={t === 0 ? 'var(--site-fg)' : AXIS} />
        {/if}
      {/each}

      <Line.Segment point1={[-dot.current, 0]} point2={[0, 0]} color="var(--ink-sea)" weight={6} opacity={0.45} />
      <Line.Segment point1={[0, 0]} point2={[dot.current, 0]} color="var(--ink-sea)" weight={6} />
      <Line.Segment point1={[0, -14]} point2={[0, ABOVE]} color="var(--site-fg)" weight={2.5} />

      <Point x={-dot.current} y={0} color="var(--ink-sea)" />
      {#if value !== 0}
        <Text x={labelAt(-dot.current)} y={35} latex={String(-value)} size={18} color="var(--ink-sea-text)" />
        <Text x={labelAt(dot.current)} y={35} latex={String(value)} size={18} color="var(--ink-orange-text)" />
      {/if}
      <MovablePoint
        bind:x={() => dot.current, place}
        y={0}
        color="var(--ink-orange)"
        step={1 / stopsPerStep}
        {constrain}
        label="Your number"
        {says}
      />
    </Mafs>
  </div>

  {#if flips}
    <button type="button" class="button plain" aria-label="Multiply by negative 1" onclick={flip}><Tex math="\times\,(-1)" /></button>
    <div aria-live="polite">
      <p class="product"><Tex math="{factors}{count === 0 ? value : inBrackets(first)}{count === 0 ? '' : ` = ${value}`}" /></p>
      <p class="count">
        {#if count === 0}
          That's your number. No flips yet.
        {:else if first === 0}
          Zero stays where it is, however many times you flip it.
        {:else if count % 2 === 0}
          {count} flips. That's even, so you're back on the side you started from.
        {:else}
          {count} {count === 1 ? 'flip' : 'flips'}. That's odd, so you're on the other side from where you started.
        {/if}
      </p>
    </div>
  {:else}
    <p class="says">
      {#if value === 0}
        Zero is right on the mirror, so it's its own opposite.
      {:else}
        <Tex math={String(value)} /> and <Tex math={String(-value)} /> are opposites. Both are <strong>{steps(value)}</strong> from zero.
      {/if}
    </p>
  {/if}
</div>

<style>
  .widget {
    display: grid;
    justify-items: start;
    gap: 0.75rem;
    padding: clamp(1rem, 3vw, 1.5rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
  }
  .widget p {
    margin: 0;
  }
  .try { font-weight: 600; line-height: 1.5; }
  .stage {
    justify-self: stretch;
    min-width: 0;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global([data-mafs-root]) {
    width: 100%;
    height: 102px;
  }
  .says,
  .product {
    font-size: 1.125rem;
  }
  @media (max-width: 560px) {
    .says, .count { min-height: 2lh; }
  }
  @media (max-width: 374px) {
    .says, .count { min-height: 3lh; }
  }
</style>
