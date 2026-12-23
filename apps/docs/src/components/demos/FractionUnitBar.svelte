<script lang="ts">
  /**
   * Fractions as pieces of a whole, laid along the number line.
   *   <FractionUnitBar a={[3, 4]} />              pick the pieces, see where they reach
   *   <FractionUnitBar a={[3, 4]} flag />         reach the same spot with other pieces (`a` in lowest terms)
   *   <FractionUnitBar a={[1, 2]} b={[2, 3]} />   add two, by cutting them to match
   *   <FractionUnitBar fit={[[2, 5], [1, 2]]} />  how many pieces of each size fit into 1
   */
  import { Line, Mafs, MovablePoint, Polygon, Tex, Text } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { decimal, type Fraction } from './algebra';

  interface Props {
    a?: Fraction;
    /** A second fraction to add. Both bottom numbers need a name in NAMES. */
    b?: Fraction;
    /** Plant a flag at `a`. */
    flag?: boolean;
    /** Sizes to choose from, below 1 and in lowest terms. A top above 1 needs a name in NAMES. */
    fit?: Fraction[];
  }
  let { a = [3, 4], b, flag = false, fit }: Props = $props();

  const PAD = 0.09;
  const MOST_PIECES = 12;
  const MOST_CUTS = 6;
  const AXIS = 'var(--site-fg-muted)';
  const NAMES: Record<number, string> = { 2: 'half', 3: 'third', 4: 'quarter', 5: 'fifth', 6: 'sixth', 8: 'eighth' };

  let stage: HTMLDivElement;
  let width = $state(640);

  // Up and down is in screen px, so bars keep their height at any width.
  const BAR = 30;
  const above = $derived(b ? 162 : fit ? 90 : 92);
  const below = $derived(flag || fit ? 68 : 44);
  /** How far the line goes, and how far the dot does. */
  const end = $derived(fit ? 1.5 : 2);
  const most = $derived(fit ? 1 : end);

  // One fraction: how many pieces, and how small.
  let bottom = $state(fit ? fit[0][1] : a[1]);
  let reached = $state(fit ? fit[0][0] : a[0]);
  const top = $derived(Math.min(reached, most * bottom));
  const onFlag = $derived(top * a[1] === a[0] * bottom);
  let found: Fraction[] = $state([a]);

  /** Where the dot is while it's being dragged. Let go and it drops onto the nearest piece. */
  let held: number | null = $state(null);
  let isDown = false;
  function reach(x: number) {
    reached = Math.round(x * bottom);
    if (isDown) held = x;
    else check();
  }
  function letGo() {
    isDown = false;
    held = null;
    check();
  }
  /** Only where it stops counts, not what it passes on the way. */
  function check() {
    if (fit) {
      if (top < bottom || filled.includes(pick)) return;
      filled.push(pick);
    } else {
      if (!flag || !onFlag || found.some(([, d]) => d === bottom)) return;
      found = [...found, [top, bottom] as Fraction].sort((p, q) => p[1] - q[1]);
    }
    celebrateCorrect(stage);
  }

  // How many fit: which size, and how much of it has been laid. `top` counts the small parts it's made of.
  let pick = $state(0);
  let filled: number[] = $state([]);
  const size = $derived(fit ? fit[pick][0] : 1);
  const whole = $derived(Math.floor(top / size));
  const rest = $derived(top % size);
  function choose(i: number) {
    pick = i;
    [reached, bottom] = fit![i];
  }
  /** How a sentence about them starts: "2 pieces and half of another one reach". */
  const laid = $derived.by(() => {
    const pieces = whole === 1 ? '1 piece' : `${whole} pieces`;
    const part = rest > 1 ? `${rest} ${NAMES[size]}s` : size === 2 ? 'half' : `a ${NAMES[size]}`;
    if (rest === 0) return `${pieces} ${whole === 1 ? 'reaches' : 'reach'}`;
    if (whole > 0) return `${pieces} and ${part} of another one reach`;
    if (size === 2) return 'Half a piece reaches';
    return rest > 1 ? `${part} of a piece reach` : `A ${NAMES[size]} of a piece reaches`;
  });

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

  /** As it is, so 6/8 stays 6/8. */
  const unreduced = ([n, d]: Fraction) => `\\dfrac{${n}}{${d}}`;
  const ticks = $derived.by(() => {
    const parts = b ? (matched ? nowA[1] : 1) : bottom;
    return Array.from({ length: Math.floor(end * parts) + 1 }, (_, i) => i / parts);
  });
</script>

<svelte:window onpointerdown={() => (isDown = true)} onpointerup={letGo} onpointercancel={letGo} onlostpointercapture={letGo} />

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

{#snippet pole(x: number)}
  <!-- The wider line underneath keeps the flag clear of the bar. -->
  <Line.Segment point1={[x, -14]} point2={[x, 44]} color="var(--demo-stage)" weight={7} />
  <Line.Segment point1={[x, -14]} point2={[x, 44]} color="var(--ink-teal)" weight={3} />
{/snippet}

<div class="widget">
  <p class="try">
    {#if b}
      Cut the pieces until they're all the same size.
    {:else if flag}
      Reach the flag again, with a different number of pieces.
    {:else if fit}
      Drag the dot to lay pieces end to end, until you reach 1.
    {:else}
      Drag the dot, then change the size of the pieces.
    {/if}
  </p>

  {#if fit}
    <div class="sizes" role="group" aria-label="Size of the pieces">
      {#each fit as [n, d], i (i)}
        {@const answer = filled.includes(i)}
        <button type="button" class="pill" aria-pressed={pick === i} aria-label="1 divided by {n} over {d}{answer ? `, which is ${d} over ${n}` : ''}" onclick={() => choose(i)}>
          <Tex math="1 \div {unreduced([n, d])} = {answer ? unreduced([d, n]) : '{?}'}" />
        </button>
      {/each}
    </div>
  {/if}

  <div class="stage" bind:this={stage} bind:clientWidth={width} style:--height="{above + below}px">
    <Mafs
      {width}
      height={above + below}
      viewBox={{ x: [-PAD, end + PAD], y: [-below, above] }}
      preserveAspectRatio={false}
      label="Pieces laid along a number line from 0 to {end}"
    >
      {#if b}
        {@render pieces(0, nowA[1], nowA[1], 122, 'var(--ink-sea)', false)}
        {@render pieces(0, nowA[0], nowA[1], 122, 'var(--ink-sea)', true)}
        {@render pieces(0, nowB[1], nowB[1], 76, 'var(--ink-red)', false)}
        {@render pieces(0, nowB[0], nowB[1], 76, 'var(--ink-red)', true)}
        {@render pieces(0, nowA[0], nowA[1], 12, 'var(--ink-sea)', true)}
        {@render pieces(a[0] / a[1], nowB[0], nowB[1], 12, 'var(--ink-red)', true)}
        <Text x={1.16} y={137} latex={unreduced(nowA)} size={15} color="var(--ink-sea-text)" />
        <Text x={1.16} y={91} latex={unreduced(nowB)} size={15} color="var(--ink-red-text)" />
      {:else if fit}
        <!-- The last piece can stick out past 1, and then only its outline does. -->
        {#if rest > 0}{@render pieces((whole * size) / bottom, 1, bottom / size, 12, 'var(--ink-sea)', false)}{/if}
        {@render pieces(0, top, bottom, 12, 'var(--ink-sea)', true)}
        {#each { length: Math.ceil(top / size) }, i (i)}
          {@const from = (i * size) / bottom}
          {@const part = Math.min(size, top - i * size)}
          {#if i > 0}<Line.Segment point1={[from, 11]} point2={[from, 13 + BAR]} color="var(--demo-stage)" weight={7} />{/if}
          <Text x={from + part / bottom / 2} y={67} latex={i < whole ? String(i + 1) : unreduced([rest, size])} size={16} color="var(--ink-sea-text)" />
        {/each}
      {:else}
        {@render pieces(0, end * bottom, bottom, 12, 'var(--ink-sea)', false)}
        {@render pieces(0, top, bottom, 12, 'var(--ink-sea)', true)}
        <Text x={top / bottom} y={68} latex={unreduced([top, bottom])} size={16} color="var(--ink-orange-text)" />
      {/if}

      <Line.Segment point1={[-PAD, 0]} point2={[end + PAD, 0]} color={AXIS} weight={1.5} />
      {#each ticks as t (t)}
        {@const isWhole = Number.isInteger(t)}
        <Line.Segment point1={[t, isWhole ? -9 : -5]} point2={[t, isWhole ? 9 : 5]} color={isWhole ? 'var(--site-fg)' : AXIS} weight={isWhole ? 2 : 1.25} />
        {#if isWhole}<Text x={t} y={-31} latex={String(t)} size={14} color="var(--site-fg)" />{/if}
      {/each}

      {#if fit}
        {@render pole(1)}
        {#if top > 0 && top < bottom}<Text x={top / bottom} y={-45} latex={unreduced([top, bottom])} size={14} color="var(--ink-orange-text)" />{/if}
      {:else if flag}
        {@render pole(a[0] / a[1])}
        <Text x={a[0] / a[1]} y={-45} latex={unreduced(a)} size={14} color="var(--ink-teal-text)" />
      {/if}
      {#if !b}
        <MovablePoint
          bind:x={() => held ?? top / bottom, reach}
          y={0}
          color="var(--ink-orange)"
          step={1 / bottom}
          constrain={([x]) => [Math.min(most, Math.max(0, x)), 0]}
          label="How far the pieces reach"
          says="{top} over {bottom}"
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
        <Tex math="{unreduced(nowA)} + {unreduced(nowB)} = {unreduced([nowA[0] + nowB[0], nowA[1]])}" />
        <span>{nowA[0]} pieces and {nowB[0]} more, all the same size.</span>
      {:else}
        <Tex math="{unreduced(nowA)} + {unreduced(nowB)} = {'\\,?'}" />
        <span>That's {nowA[0] + nowB[0]} pieces, but of two different sizes.</span>
      {/if}
    </p>
  {:else if fit}
    <p class="says roomy" aria-live="polite">
      {#if top === 0}
        <span>Nothing laid down yet.</span>
      {:else if top < bottom}
        <span>{laid} <Tex math="{unreduced([top, bottom])}." /></span>
      {:else}
        <span>{laid} 1. You can write that as <Tex math="{unreduced([bottom, size])}." /></span>
      {/if}
    </p>
  {:else}
    <label>
      <span>Pieces in each whole <strong aria-hidden="true">{bottom}</strong></span>
      <input type="range" min="1" max={MOST_PIECES} bind:value={bottom} onchange={check} />
    </label>
    <p class={['says', { roomy: flag }]} aria-live="polite">
      {#if flag}
        {#if onFlag && bottom === a[1]}
          <span>You're on the flag. Now change the size of the pieces.</span>
        {:else if onFlag}
          <span>On it. <Tex math={unreduced([top, bottom])} /> and <Tex math={unreduced(a)} /> are the same number.</span>
        {:else}
          <span>
            {top / bottom < a[0] / a[1] ? 'Short of the flag.' : 'Past the flag.'}
            {(a[0] * bottom) % a[1] === 0 ? '' : 'Pieces this size skip right over it.'}
          </span>
        {/if}
      {:else}
        <Tex math="{unreduced([top, bottom])} = {top} \div {bottom} = {decimal(top, bottom)}" />
      {/if}
    </p>
    {#if flag}
      <p class="found">
        <span>You've reached it with</span>
        {#each found as f (f[1])}<Tex math={unreduced(f)} />{/each}
        {#if found.length === Math.floor(MOST_PIECES / a[1])}<span>That's every way there is with up to {MOST_PIECES} pieces in a whole.</span>{/if}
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
  .try { font-weight: 600; line-height: 1.5; }
  .sizes {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  /* KaTeX hangs a fraction on empty boxes that reach out of it. They'd catch the presses meant for whatever is above or below. */
  .widget :global(.katex .vlist > span) { pointer-events: none; }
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
    /* Two lines, and one of them has a fraction in it. */
    .roomy { min-height: 4.75rem; }
  }
  @media (max-width: 374px) {
    .roomy { min-height: 6.5rem; }
  }
</style>
