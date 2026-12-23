<script lang="ts">
  /**
   * Why a log turns multiplying into adding.
   *   ruler      two lengths laid end to end on a log ruler: they multiply
   *   logs       the same ruler with the log of every number underneath, and pairs to find
   *   underflow  multiply 64 probabilities and hit 0, add their logs and don't
   */
  import { Line, Mafs, MovablePoint, Point, Tex, Text, type Constraint, type Vec2 } from 'svelte-mafs';
  import { untrack } from 'svelte';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { tidy } from './algebra';

  type Mode = 'ruler' | 'logs' | 'underflow';
  const { mode = 'logs' }: { mode?: Mode } = $props();

  const log = Math.log10;

  // --- ruler and logs. Across, the chart measures log10. Up, it measures pixels.
  let a = $state(4);
  let b = $state(5);
  const endA = $derived(log(a));
  const endB = $derived(log(a) + log(b));

  const TICKS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  const LOG_TICKS = Array.from({ length: 21 }, (_, i) => i / 10);

  /** The log scale takes 52 pixels at the bottom, and everything else moves up. */
  const lift = $derived(mode === 'logs' ? 52 : 0);
  const ruler = $derived(lift + 40);
  const rowB = $derived(lift + 94);
  const rowA = $derived(lift + 144);
  const tall = $derived(lift + 184);
  const across: Vec2 = $derived([mode === 'logs' ? -0.3 : -0.1, 2.13]);

  let stage = $state<HTMLDivElement>();
  /** 0 until it has been measured, and while the lesson step it sits in is hidden. */
  let stageWidth = $state(0);
  /** On the narrowest phones the 20 and the 30 would run together. */
  const numbered = $derived(stageWidth && stageWidth < 280 ? [1, 2, 5, 10, 20, 50, 100] : [1, 2, 3, 5, 10, 20, 30, 50, 100]);
  /** A bar's name goes above the middle of the bar, but never sticks out to the left of it. */
  function nameAt(from: number, to: number): number {
    const halfName = ((mode === 'logs' ? 62 : 14) * (across[1] - across[0])) / stageWidth;
    return Math.max(from + halfName, (from + to) / 2);
  }
  const nameOf = (n: number) => (mode === 'logs' ? `\\log ${n} = ${log(n).toFixed(3)}` : String(n));

  const whole = (x: number) => Math.min(10, Math.max(1, Math.round(10 ** x)));
  const dragA: Constraint = ([x]) => [log(whole(x)), rowA];
  const dragB: Constraint = ([x]) => [endA + log(whole(x - endA)), rowB];
  /** An arrow key moves a handle to the next whole number, and those get closer together. */
  const toNext = (n: number) => log((n + 1) / n);

  // --- logs. Two pairs multiply to 10, and it doesn't matter which bar gets which.
  let found = $state<number[]>([]);
  $effect(() => {
    if (mode !== 'logs' || a * b !== 10) return;
    const smaller = Math.min(a, b);
    untrack(() => {
      if (found.includes(smaller)) return;
      found.push(smaller);
      if (found.length === 2) celebrateCorrect(stage!);
    });
  });

  // --- underflow
  const MOST = 64;
  /** The last power of 0.1 that a 32-bit number can still tell from 0. */
  const LAST = 45;
  let count = $state(8);
  const product = $derived.by(() => {
    let p = 1;
    for (let i = 0; i < count; i++) p = Math.fround(p * Math.fround(0.1));
    return p;
  });
  const productTex = $derived.by(() => {
    if (product === 0) return '0';
    const [digits, power] = product.toExponential(1).split('e');
    return `${digits} \\times 10^{${power}}`;
  });
</script>

<div class="widget">
  <p class="try">
    {#if mode === 'ruler'}
      Drag the end of each bar. What does the ruler do with your two numbers?
    {:else if mode === 'logs'}
      Find pairs whose logs add up to 1.
    {:else}
      A model gave each right character a probability of 0.1. Make the text longer until something breaks.
    {/if}
  </p>

  {#if mode === 'underflow'}
    <div class="race" style:--last="{(100 * LAST) / MOST}%">
      <p class="legend">A longer bar means a smaller number.</p>
      <div class="lane red">
        <span class="what">multiply them</span>
        <span class="track">
          <span class="fill" style:width="{product === 0 ? 0 : (100 * count) / MOST}%"></span>
          <span class="void"></span>
        </span>
        <span class="limit">too small for 32 bits</span>
        <span class="result"><Tex math={productTex} /></span>
      </div>
      <div class="lane teal">
        <span class="what">add their logs</span>
        <span class="track"><span class="fill" style:width="{(100 * count) / MOST}%"></span></span>
        <span class="result"><Tex math={`-${count}`} /></span>
      </div>
    </div>
    <label class="slider">
      <span>{count} character{count === 1 ? '' : 's'}</span>
      <input type="range" min="1" max={MOST} step="1" bind:value={count} aria-label="Number of characters" />
    </label>
    <p class="verdict" role="status">
      {#if product === 0}
        The product is 0 now. A worse model would get 0 as well, so there's nothing left to compare. The sum of logs didn't notice.
      {:else if count >= 43}
        The digits are going wrong. This should be <span class="one-piece"><Tex math={`1.0 \\times 10^{-${count}}`} />.</span> The smallest number above 0 that fits in 32 bits is about <span class="one-piece"><Tex math={'1.4 \\times 10^{-45}'} />.</span>
      {:else}
        Both say the same thing. The log of the top number is the bottom one.
      {/if}
    </p>
  {:else}
    <div class="stage" bind:this={stage} bind:clientWidth={stageWidth} style:--tall="{tall}px">
      <Mafs width={700} height={tall} viewBox={{ x: across, y: [0, tall] }} preserveAspectRatio={false} label="Two bars laid end to end above a ruler">
        <!-- The ruler. Each number sits as far along as its log. -->
        <Line.Segment point1={[0, ruler]} point2={[2, ruler]} color="var(--mafs-fg)" weight={1.5} />
        {#each TICKS as n}
          <Line.Segment point1={[log(n), ruler]} point2={[log(n), ruler + (numbered.includes(n) ? 10 : 6)]} color="var(--mafs-fg)" weight={1} />
        {/each}
        {#each numbered as n}
          <Text x={log(n)} y={ruler - 15} latex={String(n)} size={14} />
        {/each}
        {#if mode === 'logs'}
          <Line.Segment point1={[0, lift - 12]} point2={[2, lift - 12]} color="var(--mafs-fg)" weight={1.5} />
          {#each LOG_TICKS as t}
            <Line.Segment point1={[t, lift - 12]} point2={[t, lift - 12 + (t % 0.5 === 0 ? 10 : 6)]} color="var(--mafs-fg)" weight={1} />
          {/each}
          {#each [0, 0.5, 1, 1.5, 2] as t}
            <Text x={t} y={lift - 27} latex={tidy(t)} size={14} />
          {/each}
          <Text x={-0.17} y={lift - 12} latex={'\\log'} size={15} />
        {/if}

        <!-- The second bar starts where the first one stops. -->
        <Line.Segment point1={[endA, rowA]} point2={[endA, rowB]} color="var(--site-fg-muted)" weight={1.5} svg={{ 'stroke-dasharray': '4 4' }} />
        <Line.Segment point1={[endB, rowB]} point2={[endB, ruler]} color="var(--ink-teal)" weight={2} />
        <Line.Segment point1={[0, rowA]} point2={[endA, rowA]} color="var(--ink-sea)" weight={8} />
        <Line.Segment point1={[endA, rowB]} point2={[endB, rowB]} color="var(--ink-red)" weight={8} />
        {#if stageWidth}
          <Text x={nameAt(0, endA)} y={rowA + 23} latex={nameOf(a)} color="var(--ink-sea-text)" size={16} />
          <Text x={nameAt(endA, endB)} y={rowB + 23} latex={nameOf(b)} color="var(--ink-red-text)" size={16} />
        {/if}
        <Point x={endB} y={ruler} color="var(--ink-teal)" />
        {#if mode === 'logs'}<Point x={endB} y={lift - 12} color="var(--ink-teal)" />{/if}

        <MovablePoint bind:x={() => endA, (x) => (a = whole(x))} y={rowA} color="var(--ink-sea)" step={toNext(a)} constrain={dragA} label="End of the first bar" says={String(a)} />
        <MovablePoint bind:x={() => endB, (x) => (b = whole(x - endA))} y={rowB} color="var(--ink-red)" step={toNext(b)} constrain={dragB} label="End of the second bar" says={String(b)} />
      </Mafs>
    </div>

    <div class="sums">
      <span class="a"><Tex math={String(a)} /></span><Tex math="\times" /><span class="b"><Tex math={String(b)} /></span><Tex math="=" /><span class="ab"><Tex math={String(a * b)} /></span>
      {#if mode === 'logs'}
        <span class="a"><Tex math={`\\log ${a}`} /></span><Tex math="+" /><span class="b"><Tex math={`\\log ${b}`} /></span><Tex math="=" /><span class="ab"><Tex math={`\\log ${a * b}`} /></span>
        <span class="a"><Tex math={log(a).toFixed(3)} /></span><Tex math="+" /><span class="b"><Tex math={log(b).toFixed(3)} /></span><Tex math="=" /><span class="ab"><Tex math={log(a * b).toFixed(3)} /></span>
      {/if}
    </div>
    <p class={mode === 'logs' ? 'count' : 'sr-only'} role="status">
      <span class="sr-only">
        {a} times {b} is {a * b}.
        {#if mode === 'logs'}Their logs add up to {log(a * b).toFixed(3)}.{/if}
      </span>
      {#if mode === 'logs'}
        {found.length === 2 ? 'Both found. They multiply to 10.' : `${found.length || 'None'} found so far.`}
      {/if}
    </p>
  {/if}
</div>

<style>
  .widget {
    display: flex;
    flex-direction: column;
    gap: 0.95rem;
    container-type: inline-size;
    background: var(--demo-card);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    padding: clamp(0.9rem, 2vw, 1.25rem);
    box-shadow: var(--shadow-card);
  }
  .widget p {
    margin: 0;
  }
  .try {
    font-weight: 600;
    line-height: 1.5;
  }

  .stage {
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
    overflow: hidden;
    user-select: none;
    -webkit-user-select: none;
  }
  .stage :global(svg) {
    display: block;
    width: 100%;
    height: var(--tall);
  }

  .sums {
    display: grid;
    grid-template-columns: repeat(5, max-content);
    justify-content: center;
    justify-items: center;
    align-items: baseline;
    gap: 0.35rem 0.8em;
    /* All five columns have to fit, however big the text is. */
    font-size: min(1.15rem, 7cqw);
  }
  .count {
    text-align: center;
    text-wrap: balance;
  }
  .a {
    color: var(--ink-sea-text);
  }
  .b {
    color: var(--ink-red-text);
  }
  .ab {
    color: var(--ink-teal-text);
  }

  .race {
    display: grid;
    gap: 0.9rem;
    padding: 1rem;
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
  }
  .legend {
    font-size: 0.95rem;
    color: var(--site-fg-muted);
  }
  .lane {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.35rem 1rem;
  }
  .red {
    --ink: var(--ink-red);
    --words: var(--ink-red-text);
  }
  .teal {
    --ink: var(--ink-teal);
    --words: var(--ink-teal-text);
  }
  .what,
  .result {
    font-weight: 600;
    color: var(--words);
  }
  .result {
    font-size: 1.15rem;
  }
  .track {
    order: 1;
    flex-basis: 100%;
    position: relative;
    height: 18px;
    overflow: hidden;
    border-radius: var(--radius-sm);
    background: var(--site-border);
  }
  .fill {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--ink);
  }
  /* Past here a 32-bit number can only be 0. */
  .void {
    position: absolute;
    inset: 0 0 0 var(--last);
    background: repeating-linear-gradient(45deg, var(--demo-stage) 0 5px, var(--ink) 5px 7px);
  }

  .limit {
    order: 2;
    width: calc(100% - var(--last));
    margin-left: auto;
    text-align: center;
    font-size: 0.8rem;
    line-height: 1.3;
    color: var(--words);
  }

  .slider {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.9rem;
  }
  .slider span {
    min-width: 7rem;
    font-variant-numeric: tabular-nums;
  }
  .slider input {
    flex: 1 1 9rem;
    min-width: 0;
  }
  /* Room for the longest message. */
  .verdict {
    min-height: 3.6em;
  }
  @container (max-width: 25rem) {
    .verdict {
      min-height: 7em;
    }
  }
  @container (max-width: 17rem) {
    .count {
      min-height: 3.6em;
    }
    .verdict {
      min-height: 10.8em;
    }
  }
</style>
