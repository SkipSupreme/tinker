<script lang="ts">
  /** One number on the line, spelled as a fraction, a decimal and a percent. */
  import { Line, Mafs, MovablePoint, Text } from 'svelte-mafs';
  import { readNumber } from '../../lib/answer';
  import { gcd } from './algebra';

  /** Top and bottom, in lowest terms. Kept exact, so 1/3 never turns into 0.333. */
  type Fraction = [number, number];

  interface Props {
    start?: Fraction;
  }
  let { start = [3, 8] }: Props = $props();

  const PAD = 0.06;
  const ABOVE = 74;
  const BELOW = 44;
  const AXIS = 'var(--site-fg-muted)';
  // Every fortieth has a short spelling all three ways: eighths, fifths, tenths.
  const STOPS = 40;
  const MOST_PIECES = 10_000;

  const lowest = (n: number, d: number): Fraction => [n / gcd(n, d), d / gcd(n, d)];

  let number: Fraction = $state(start);
  const [top, bottom] = $derived(number);
  let width = $state(640);

  // A long bottom number near either end would hang off the chart.
  const labelAt = $derived.by(() => {
    const half = (4.5 * String(bottom).length * (1 + 2 * PAD)) / width - PAD;
    return Math.min(1 - half, Math.max(half, top / bottom));
  });

  /** Digits of top ÷ bottom, with … when they go on. */
  function digits(n: number, d: number, places: number) {
    const cut = Math.floor((n * 10 ** places) / d);
    const text = String(cut / 10 ** places);
    return cut * d === n * 10 ** places ? text : `${(cut / 10 ** places).toFixed(places)}…`;
  }
  const spellings = $derived({
    fraction: `${top}/${bottom}`,
    decimal: digits(top, bottom, 4),
    percent: `${digits(top * 100, bottom, 2)}%`,
  });
  // A decimal ends only when tenths, hundredths and so on can be cut into `bottom` pieces.
  const goesOn = $derived.by(() => {
    let rest = bottom;
    for (const p of [2, 5]) while (rest % p === 0) rest /= p;
    return rest !== 1;
  });
  type Spelling = keyof typeof spellings;
  const boxes: { name: Spelling; label: string }[] = [
    { name: 'fraction', label: 'Fraction' },
    { name: 'decimal', label: 'Decimal' },
    { name: 'percent', label: 'Percent' },
  ];

  // The box they are typing in keeps their text until they leave it. If it
  // made no sense, that is the time to say so.
  let typingIn: Spelling | null = $state(null);
  let typed = $state('');
  let problem = $state('');

  function show(next: Fraction) {
    number = next;
    problem = '';
  }

  const isWhole = (v: number) => Math.abs(v - Math.round(v)) < 1e-9;

  /** What they typed as an exact fraction, or a sentence about why it can't be one. */
  function exactly(raw: string, box: Spelling): Fraction | string {
    const read = readNumber(raw);
    if (!read) return `I couldn't read that as a ${box}. Something like ${spellings[box]} works.`;
    const one = box === 'percent' || read.percent ? 100 : 1;
    if (read.value < 0 || read.value > one) return 'This line only goes from 0 to 1.';

    // A decimal says its own bottom number. A typed fraction arrives already
    // divided, so look for the bottom number that undoes it.
    let d = 10 ** (read.decimals ?? 0);
    while (read.decimals === null && d < MOST_PIECES && !isWhole(read.value * d)) d++;
    const exact = lowest(Math.round(read.value * d), d * one);
    return isWhole(read.value * d) && exact[1] <= MOST_PIECES ? exact : 'That has more digits than this line can show.';
  }

  function type(raw: string, box: Spelling) {
    typed = raw;
    const next = exactly(raw, box);
    if (typeof next !== 'string') show(next);
    else problem = raw.trim() === '' ? '' : next;
  }
</script>

<div class="widget">
  <p>Drag the dot, or type your own number into any box. Try 1/3.</p>

  <div class="stage" bind:clientWidth={width}>
    <Mafs
      {width}
      height={ABOVE + BELOW}
      viewBox={{ x: [-PAD, 1 + PAD], y: [-BELOW, ABOVE] }}
      preserveAspectRatio={false}
      label="Number line from 0 to 1"
    >
      <Line.Segment point1={[-PAD, 0]} point2={[1 + PAD, 0]} color={AXIS} weight={1.5} />
      {#each { length: 11 }, i (i)}
        {@const end = i % 10 === 0}
        <Line.Segment point1={[i / 10, end ? -9 : -5]} point2={[i / 10, end ? 9 : 5]} color={end ? 'var(--site-fg)' : AXIS} weight={end ? 2 : 1.25} />
      {/each}
      <Text x={0} y={-31} latex="0" size={14} color="var(--site-fg)" />
      <Text x={1} y={-31} latex="1" size={14} color="var(--site-fg)" />

      <Line.Segment point1={[0, 0]} point2={[top / bottom, 0]} color="var(--ink-sea)" weight={6} />
      <Text x={labelAt} y={46} latex="\dfrac{'{'}{top}{'}'}{'{'}{bottom}{'}'}" size={16} color="var(--ink-orange-text)" />
      <MovablePoint
        bind:x={() => top / bottom, (x) => show(lowest(Math.round(x * STOPS), STOPS))}
        y={0}
        color="var(--ink-orange)"
        step={1 / STOPS}
        constrain={([x]) => [Math.min(1, Math.max(0, Math.round(x * STOPS) / STOPS)), 0]}
        label="Your number"
      />
    </Mafs>
  </div>

  <div class="boxes">
    {#each boxes as { name, label } (name)}
      <label>
        {label}
        <input
          type="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          value={typingIn === name ? typed : spellings[name]}
          onfocus={(e) => { typingIn = name; typed = spellings[name]; e.currentTarget.select(); }}
          oninput={(e) => type(e.currentTarget.value, name)}
          onblur={() => (typingIn = null)}
          onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
    {/each}
  </div>

  <p class="says" aria-live="polite">
    {#if problem && !typingIn}
      {problem}
    {:else if goesOn}
      As a decimal this one goes on forever. The fraction says it exactly.
    {:else}
      One spot on the line, spelled three ways.
    {/if}
  </p>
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
    height: 118px;
  }
  .boxes {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.75rem;
  }
  label {
    display: grid;
    gap: 0.25rem;
    font-size: 0.9375rem;
    color: var(--site-fg-muted);
  }
  input {
    width: 100%;
    min-height: 48px;
    padding: 0 0.75rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--input-bg);
    color: var(--site-fg);
    font-size: 1.25rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .says {
    min-height: 1.7em;
  }
  @media (max-width: 560px) {
    .boxes { gap: 0.5rem; }
    input { padding: 0 0.4rem; font-size: 1rem; }
  }
</style>
