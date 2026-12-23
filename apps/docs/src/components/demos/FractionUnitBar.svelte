<script lang="ts">
  /**
   * Fractions as pieces of a whole, laid along the number line.
   *   <FractionUnitBar a={[3, 4]} />              pick the pieces, see where they reach
   *   <FractionUnitBar a={[3, 4]} flag />         reach the same spot with other pieces (`a` in lowest terms)
   *   <FractionUnitBar a={[1, 2]} b={[2, 3]} />   add two, by cutting them to match
   */
  import { Line, Mafs, MovablePoint, Polygon, Tex, Text } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';

  /** Top and bottom. */
  type Fraction = [number, number];

  interface Props {
    a?: Fraction;
    /** A second fraction to add. Its bottom number has a name in NAMES. */
    b?: Fraction;
    /** Plant a flag at `a`. */
    flag?: boolean;
  }
  let { a = [3, 4], b, flag = false }: Props = $props();

  const WHOLES = 2;
  const PAD = 0.09;
  const MOST_PIECES = 12;
  const MOST_CUTS = 6;
  const AXIS = 'var(--site-fg-muted)';
  const NAMES: Record<number, string> = { 2: 'half', 3: 'third', 4: 'quarter', 5: 'fifth', 6: 'sixth', 8: 'eighth' };

  let stage: HTMLDivElement;
  let width = $state(640);

  // Up and down is in screen px, so bars keep their height at any width.
  const BAR = 30;
  const above = $derived(b ? 162 : 92);
  const below = $derived(flag ? 68 : 44);

  // One fraction: how many pieces, and how small.
  let bottom = $state(a[1]);
  let reached = $state(a[0]);
  const top = $derived(Math.min(reached, WHOLES * bottom));
  const onFlag = $derived(top * a[1] === a[0] * bottom);
  let found: Fraction[] = $state([a]);
  /** Where the dot is while it's being held. Let go and it drops onto the nearest piece. */
  let held: number | null = $state(null);

  function reach(x: number) {
    held = x;
    reached = Math.round(x * bottom);
    check();
  }
  function resize() {
    held = null;
    check();
  }
  function check() {
    if (!flag || !onFlag || found.some(([, d]) => d === bottom)) return;
    found = [...found, [top, bottom] as Fraction].sort((p, q) => p[1] - q[1]);
    celebrateCorrect(stage);
  }

  // Two fractions: how many parts each piece is cut into.
  let cutsA = $state(1);
  let cutsB = $state(1);
  const nowA = $derived<Fraction>([a[0] * cutsA, a[1] * cutsA]);
  const nowB = $derived<Fraction>(b ? [b[0] * cutsB, b[1] * cutsB] : [0, 1]);
  const matched = $derived(nowA[1] === nowB[1]);
  let matchedBefore = $state(false);

  function compare() {
    if (!matched || matchedBefore) return;
    matchedBefore = true;
    celebrateCorrect(stage);
  }

  const frac = ([n, d]: Fraction) => `\\dfrac{${n}}{${d}}`;
  /** 0.75 when that is all of it, 0.333… when it goes on. */
  function decimal([n, d]: Fraction) {
    const thousandths = Math.floor((n * 1000) / d);
    return thousandths * d === n * 1000 ? `= ${n / d}` : `= ${(thousandths / 1000).toFixed(3)}\\ldots`;
  }
  const ticks = $derived.by(() => {
    const size = b ? (matched ? nowA[1] : 1) : bottom;
    return Array.from({ length: WHOLES * size + 1 }, (_, i) => i / size);
  });
</script>

<svelte:window onpointerup={() => (held = null)} onpointercancel={() => (held = null)} />

{#snippet pieces(from: number, count: number, size: number, y: number, color: string, solid: boolean)}
  {#each { length: count }, i (i)}
    {@const left = from + i / size}
    <Polygon
      points={[[left, y], [left + 1 / size, y], [left + 1 / size, y + BAR], [left, y + BAR]]}
      color={solid ? 'var(--demo-stage)' : `color-mix(in srgb, ${color} 45%, transparent)`}
      weight={solid ? 1.5 : 1}
      fillColor={color}
      fillOpacity={solid ? 0.85 : 0.06}
    />
  {/each}
{/snippet}

<div class="widget">
  <p>
    {#if b}
      Cut the pieces until they're all the same size.
    {:else if flag}
      Reach the flag again, with a different number of pieces.
    {:else}
      Drag the dot, then change the size of the pieces.
    {/if}
  </p>

  <div class="stage" bind:this={stage} bind:clientWidth={width} style:--height="{above + below}px">
    <Mafs
      {width}
      height={above + below}
      viewBox={{ x: [-PAD, WHOLES + PAD], y: [-below, above] }}
      preserveAspectRatio={false}
      label="Pieces laid along a number line from 0 to {WHOLES}"
    >
      {#if b}
        {@render pieces(0, nowA[1], nowA[1], 122, 'var(--ink-sea)', false)}
        {@render pieces(0, nowA[0], nowA[1], 122, 'var(--ink-sea)', true)}
        {@render pieces(0, nowB[1], nowB[1], 76, 'var(--ink-red)', false)}
        {@render pieces(0, nowB[0], nowB[1], 76, 'var(--ink-red)', true)}
        {@render pieces(0, nowA[0], nowA[1], 12, 'var(--ink-sea)', true)}
        {@render pieces(a[0] / a[1], nowB[0], nowB[1], 12, 'var(--ink-red)', true)}
        <Text x={1.16} y={137} latex={frac(nowA)} size={15} color="var(--ink-sea-text)" />
        <Text x={1.16} y={91} latex={frac(nowB)} size={15} color="var(--ink-red-text)" />
      {:else}
        {@render pieces(0, WHOLES * bottom, bottom, 12, 'var(--ink-sea)', false)}
        {@render pieces(0, top, bottom, 12, 'var(--ink-sea)', true)}
        <Text x={top / bottom} y={68} latex={frac([top, bottom])} size={16} color="var(--ink-orange-text)" />
      {/if}

      <Line.Segment point1={[-PAD, 0]} point2={[WHOLES + PAD, 0]} color={AXIS} weight={1.5} />
      {#each ticks as t (t)}
        {@const whole = Number.isInteger(t)}
        <Line.Segment point1={[t, whole ? -9 : -5]} point2={[t, whole ? 9 : 5]} color={whole ? 'var(--site-fg)' : AXIS} weight={whole ? 2 : 1.25} />
        {#if whole}<Text x={t} y={-31} latex={String(t)} size={14} color="var(--site-fg)" />{/if}
      {/each}

      {#if flag}
        <!-- The wider line underneath keeps the flag clear of the bar. -->
        <Line.Segment point1={[a[0] / a[1], -14]} point2={[a[0] / a[1], 44]} color="var(--demo-stage)" weight={7} />
        <Line.Segment point1={[a[0] / a[1], -14]} point2={[a[0] / a[1], 44]} color="var(--ink-teal)" weight={3} />
        <Text x={a[0] / a[1]} y={-45} latex={frac(a)} size={14} color="var(--ink-teal-text)" />
      {/if}
      {#if !b}
        <MovablePoint
          bind:x={() => held ?? top / bottom, reach}
          y={0}
          color="var(--ink-orange)"
          step={1 / bottom}
          constrain={([x]) => [Math.min(WHOLES, Math.max(0, x)), 0]}
          label="How far the pieces reach"
        />
      {/if}
    </Mafs>
  </div>

  {#if b}
    <label>
      <span>Cut each <span class="sea">{NAMES[a[1]]}</span> into <strong aria-hidden="true">{cutsA}</strong></span>
      <input type="range" min="1" max={MOST_CUTS} bind:value={cutsA} oninput={compare} />
    </label>
    <label>
      <span>Cut each <span class="red">{NAMES[b[1]]}</span> into <strong aria-hidden="true">{cutsB}</strong></span>
      <input type="range" min="1" max={MOST_CUTS} bind:value={cutsB} oninput={compare} />
    </label>
    <p class="says" aria-live="polite">
      {#if matched}
        <Tex math="{frac(nowA)} + {frac(nowB)} = {frac([nowA[0] + nowB[0], nowA[1]])}" />
        <span>{nowA[0]} pieces and {nowB[0]} more, all the same size.</span>
      {:else}
        <Tex math="{frac(nowA)} + {frac(nowB)} = {'\\,?'}" />
        <span>That's {nowA[0] + nowB[0]} pieces, but of two different sizes.</span>
      {/if}
    </p>
  {:else}
    <label>
      <span>Pieces in each whole <strong aria-hidden="true">{bottom}</strong></span>
      <input type="range" min="1" max={MOST_PIECES} bind:value={bottom} oninput={resize} />
    </label>
    <p class="says" aria-live="polite">
      {#if flag}
        {#if onFlag && bottom === a[1]}
          <span>You're on the flag. Now change the size of the pieces.</span>
        {:else if onFlag}
          <span>On it. <Tex math={frac([top, bottom])} /> and <Tex math={frac(a)} /> are the same number.</span>
        {:else}
          <span>
            {top / bottom < a[0] / a[1] ? 'Short of the flag.' : 'Past the flag.'}
            {(a[0] * bottom) % a[1] === 0 ? '' : 'Pieces this size skip right over it.'}
          </span>
        {/if}
      {:else}
        <Tex math="{frac([top, bottom])} = {top} \div {bottom} {decimal([top, bottom])}" />
      {/if}
    </p>
    {#if flag}
      <p class="found">
        <span>You've reached it with</span>
        {#each found as f (f[1])}<Tex math={frac(f)} />{/each}
        {#if found.length === Math.floor(MOST_PIECES / a[1])}<span>That's every way there is with {MOST_PIECES} pieces or fewer.</span>{/if}
      </p>
    {/if}
  {/if}
</div>

<style>
  .widget {
    display: grid;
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
  .stage {
    min-width: 0;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global([data-mafs-root]) {
    width: 100%;
    height: var(--height);
  }
  label {
    display: grid;
    grid-template-columns: 13rem 1fr;
    align-items: center;
    gap: 0 1rem;
  }
  .sea { font-weight: 600; color: var(--ink-sea-text); }
  .red { font-weight: 600; color: var(--ink-red-text); }
  .says,
  .found {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 1rem;
    min-height: 3rem;
  }
  .says { font-size: 1.125rem; }
  .found { color: var(--site-fg-muted); }
  @media (max-width: 560px) {
    label { grid-template-columns: 1fr; }
  }
</style>
