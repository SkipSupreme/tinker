<script lang="ts">
  /**
   * Checking a backward rule by nudging.
   *   nudge  how small the nudge should be: too big and the curve bends, too small and the digits run out
   *   rules  four rules against the nudge. Two are wrong, and at x = 0 nobody can tell.
   */
  import { Mafs, Tex, Text } from 'svelte-mafs';
  import { plain, tidy } from './algebra';

  interface Props {
    show?: 'nudge' | 'rules';
  }
  const { show = 'nudge' }: Props = $props();

  // --- nudge: the slope of tanh at 1
  const AT = 1;
  const TRUE = 1 - Math.tanh(AT) ** 2;
  const bothSides = (h: number) => (Math.tanh(AT + h) - Math.tanh(AT - h)) / (2 * h);
  const oneSide = (h: number) => (Math.tanh(AT + h) - Math.tanh(AT)) / h;
  /** How many digits of the slope are right. */
  const digits = (guess: number) => Math.max(0, -Math.log10(Math.max(1e-16, Math.abs(guess - TRUE) / TRUE)));
  const SIZES = Array.from({ length: 17 }, (_, k) => k);
  const CURVES = [
    { says: 'both sides', ink: 'sea', of: bothSides },
    { says: 'one side', ink: 'red', of: oneSide },
  ].map((curve) => ({ ...curve, right: SIZES.map((k) => digits(curve.of(10 ** -k))) }));

  /** h is 10 to the minus this. */
  let k = $state(1);
  const h = $derived(10 ** -k);
  const [up, low] = $derived([AT + h, AT - h].map((x) => Math.tanh(x).toFixed(16)));
  /** How many characters two numbers share before they part. */
  function shared(a: string, b: string): number {
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return i;
  }
  const same = $derived(shared(up, low));
  const guess = $derived(bothSides(h).toFixed(12));
  const right = $derived(shared(guess, TRUE.toFixed(12)));
  const says = $derived.by(() => {
    if (up === low) return 'The two numbers are the same now, down to the last digit the computer keeps. Their difference is 0, and so is the slope.';
    if (k <= 4) return 'The nudge is too big. Between its two ends the curve bends, and the slope across it is off.';
    if (k <= 6) return 'This is about as good as it gets.';
    return 'The nudge is too small. The two numbers share most of their digits, and only what is left at the end can tell you the slope.';
  });

  let width = $state(0);
  const tall = $derived(width < 480 ? 1.6 : 1);
  const gutter = $derived((-34 * 16) / Math.max(200, width - 34));
  /** Room for half of the last label. */
  const end = $derived(16 + (20 * 16) / Math.max(200, width - 54));

  // --- rules
  const RULES = [
    { math: 'x^3', rule: '3 * x ** 2', run: (x: number) => x ** 3, says: (x: number) => 3 * x * x },
    { math: '\\tanh x', rule: '1 - x ** 2', run: Math.tanh, says: (x: number) => 1 - x * x },
    { math: 'e^x', rule: 'out', run: Math.exp, says: Math.exp },
    { math: 'x \\times x', rule: 'x', run: (x: number) => x * x, says: (x: number) => x },
  ];
  let x = $state(0);
  const nudged = (run: (x: number) => number) => (run(x + 1e-5) - run(x - 1e-5)) / 2e-5;
  const checks = $derived(RULES.map(({ run, says }) => ({ rule: says(x), nudge: nudged(run), agree: Math.abs(says(x) - nudged(run)) < 1e-6 })));
  const caught = $derived(checks.filter((check) => !check.agree).length);
</script>

{#snippet parted(number: string, at: number, end: string)}
  <span class="digits">{number.slice(0, at).replace('-', '−')}<b class={end}>{number.slice(at)}</b></span>
{/snippet}

<div class="widget">
  {#if show === 'nudge'}
    <p class="try">Make the nudge smaller, and keep going. When does the slope of <Tex math="\tanh" /> stop getting better?</p>
    <label class="slider">
      <span><Tex math={`h = 10^{-${k}}`} /></span>
      <input type="range" min="0" max="16" bind:value={k} aria-label="How small the nudge is" aria-valuetext="10 to the minus {k}" />
    </label>
    <dl>
      <div><dt><Tex math="\tanh(1 + h)" /></dt><dd>{@render parted(up, same, 'bold')}</dd></div>
      <div><dt><Tex math="\tanh(1 - h)" /></dt><dd>{@render parted(low, same, 'bold')}</dd></div>
      <div><dt>slope across</dt><dd>{@render parted(guess, right, 'wrong')}</dd></div>
      <div><dt>real slope</dt><dd class="digits">{TRUE.toFixed(12)}</dd></div>
    </dl>
    <div>
      <p class="caption"><span>up: how many digits are right</span><span>across: <Tex math="h" />, from big to small</span></p>
      <div class="stage" bind:clientWidth={width}>
        <Mafs width={740} height={230 * tall} viewBox={{ x: [gutter, end], y: [-2.2, 12.4] }} preserveAspectRatio={false} label="How many digits of the slope are right, for every size of nudge">
          <path d="M0 0H16M0 0V12" class="axis" />
          {#each [4, 8, 12] as n (n)}<path d="M0 {n}H16" class="grid" /><Text x={gutter / 2} y={n} latex={String(n)} size={14} />{/each}
          {#each [4, 8, 12, 16] as n (n)}<Text x={n - 0.15} y={-1.2} latex={`10^{-${n}}`} size={14} />{/each}
          <path d="M{k} 0V12" class="here" />
          {#each CURVES as { ink, right } (ink)}<path d="M{right.map((d, i) => `${i} ${d}`).join('L')}" class="curve" stroke="var(--ink-{ink})" />{/each}
        </Mafs>
      </div>
      <p class="legend">{#each CURVES as { says, ink, right } (ink)}<span><i style:background="var(--ink-{ink})"></i>nudging {says}: <b>{Math.floor(right[k])}</b></span>{/each}</p>
    </div>
    <p class="status long" role="status">{says}</p>
  {:else}
    <p class="try">Two of these four rules are wrong. Move <Tex math="x" /> until you can tell which.</p>
    <label class="slider">
      <span><Tex math="x" /> = <b class="orange">{plain(x)}</b></span>
      <input type="range" min="-2" max="2" step="0.1" bind:value={x} aria-label="x" />
    </label>
    <table>
      <thead><tr><th scope="col">function and its rule</th><th scope="col">rule says</th><th scope="col">nudge says</th></tr></thead>
      <tbody>
        {#each RULES as { math, rule }, i (math)}
          {@const { rule: byRule, nudge, agree } = checks[i]}
          <tr class={{ off: !agree }}>
            <th scope="row"><span class="both"><Tex {math} /><code>{rule}</code></span></th>
            <td>{tidy(byRule, 3).replace('-', '−')}</td>
            <td>{tidy(nudge, 3).replace('-', '−')} <span aria-label={agree ? 'they agree' : 'they differ'}>{agree ? '✓' : '✗'}</span></td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="status" role="status">
      {#if caught === 2}
        Two of them are caught. A <Tex math="\tanh" /> needs what came out, and <Tex math="x \times x" /> has two wires.
      {:else if caught === 1}
        Only one of them is caught here. Try another spot.
      {:else}
        All four pass. At <Tex math="x = 0" /> the wrong rules give the right number.
      {/if}
    </p>
  {/if}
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
  }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .orange { color: var(--ink-orange-text); }
  .digits, .widget td, b { font-variant-numeric: tabular-nums; }
  .slider { display: grid; grid-template-columns: 6rem 1fr; align-items: center; }

  dl { display: grid; gap: 0.3rem; margin: 0; }
  dl div { display: flex; flex-wrap: wrap; align-items: baseline; }
  dt { flex: 0 0 6.75rem; }
  @media (min-width: 640px) {
    dt { flex-basis: 8.5rem; }
  }
  dd { margin: 0; }
  .bold { font-weight: 700; }
  .wrong { color: var(--ink-red-text); font-weight: 600; }

  .caption, .legend { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1.5rem; font-size: 0.9375rem; color: var(--site-fg-muted); }
  .caption { margin-bottom: 0.4rem; }
  .legend { justify-content: flex-start; margin-top: 0.5rem; color: var(--site-fg); }
  .legend i { display: inline-block; width: 1.4rem; height: 4px; margin-right: 0.5rem; border-radius: 2px; vertical-align: middle; }
  .stage { border-radius: var(--radius-lg); background: var(--demo-stage); overflow: hidden; }
  .stage path { fill: none; vector-effect: non-scaling-stroke; }
  .axis { stroke: var(--mafs-fg); }
  .grid { stroke: var(--mafs-grid-color); }
  .here { stroke: var(--ink-orange); stroke-width: 2.5; }
  .curve { stroke-width: 3; stroke-linejoin: round; }
  /* The longest thing it says, so that nothing below it jumps. */
  .status { min-height: 1.7rem; }
  .status.long { min-height: 3.3rem; }
  @media (max-width: 480px) {
    .status { min-height: 5rem; }
    .status.long { min-height: 6.6rem; }
  }

  /* .widget is there to win from the tables in lesson.css. */
  .widget table { display: table; width: 100%; margin: 0; border-collapse: collapse; }
  .widget :is(th, td) { padding: 0.55rem 0.4rem 0.55rem 0; border: 0; border-bottom: 1px solid var(--site-border); background: none; text-align: left; font-weight: 400; }
  .widget thead th { font-size: 0.875rem; color: var(--site-fg-muted); vertical-align: bottom; }
  .widget td { white-space: nowrap; }
  .widget .off td { color: var(--ink-red-text); font-weight: 700; }
  /* On a phone the rule goes under its function. */
  .both { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.2rem 1rem; }
  .both > :global(:first-child) { flex: 0 0 4rem; }
  .both code { white-space: nowrap; }
  @media (max-width: 480px) {
    .both { flex-direction: column; }
    .both > :global(:first-child) { flex: none; }
  }
</style>
