<script lang="ts">
  /**
   * Eight numbers on their way to a neuron that adds them up. Dropout deletes some
   * of them at random, so the neuron gets a different sum every time. The widget
   * keeps every sum, and shows what they average to.
   */
  import { Mafs, Tex, Text } from 'svelte-mafs';
  import { seededRng } from '../../lib/m18/engine/rng';
  import { mean } from './chance';
  import { fmt } from './row-vectors';

  /** Chosen by hand. They add up to 20. */
  const NUMBERS = [3, 1, 4, 2, 5, 1, 2, 2];
  const TOTAL = 20;
  const MOST = 0.7;
  const TALLEST = 5 / (1 - MOST);

  let p = $state(0.5);
  let scaled = $state(true);
  const dice = seededRng('dropout');
  const draw = () => NUMBERS.map(() => dice() >= p);
  let kept = $state(draw());
  let sums = $state.raw<number[]>([]);

  const scale = $derived(scaled ? 1 / (1 - p) : 1);
  const through = $derived(NUMBERS.map((x, k) => (kept[k] ? scale * x : 0)));
  const sumOf = (mask: boolean[]) => scale * NUMBERS.reduce((sum, x, k) => (mask[k] ? sum + x : sum), 0);
  const last = $derived(sumOf(kept));
  const average = $derived(mean(sums));

  function sample(times: number): void {
    const more = Array.from({ length: times }, draw);
    kept = more[times - 1];
    sums = [...sums, ...more.map(sumOf)];
  }
  /** Sums from before the change don't belong with the ones after it. */
  function startOver(): void {
    kept = draw();
    sums = [sumOf(kept)];
  }
  startOver();

  // Drawing. Sums past the right edge go in the last bar.
  const EDGE = 60;
  /** Room for half of the number at either end, down to the narrowest phone. */
  const PAD = 2.3;
  const BAR = 2;
  const bars = $derived.by(() => {
    const counts = new Array<number>(EDGE / BAR + 1).fill(0);
    for (const sum of sums) counts[Math.min(counts.length - 1, Math.floor(sum / BAR + 0.5 + 1e-9))]++;
    const most = Math.max(...counts);
    return counts.map((n) => n / most);
  });
  let width = $state(740);
  const perPx = $derived((EDGE + 2 * PAD) / width);
</script>

<div class="widget">
  <p class="try">Draw a few masks and watch the sum jump around. Then draw 200, and see where they balance.</p>

  <div class="numbers" role="img" aria-label="Eight numbers, {kept.filter((k) => !k).length} of them deleted">
    {#each NUMBERS as x, k (k)}
      <div class="one" class:gone={!kept[k]}>
        <span class="bar" style:height="{(100 * (kept[k] ? through[k] : x)) / TALLEST}%"></span>
        <b>{kept[k] ? fmt(through[k], Number.isInteger(through[k]) ? 0 : 1) : '0'}</b>
      </div>
    {/each}
  </div>

  <div>
    <p class="caption"><span>every sum so far</span><span><i></i>their average</span></p>
    <div class="stage" bind:clientWidth={width}>
      <Mafs width={740} height={190} viewBox={{ x: [-PAD, EDGE + PAD], y: [-0.42, 1.28] }} preserveAspectRatio={false} label="A bar for each size of sum, and a triangle where they balance">
        {#each bars as h, k (k)}
          {#if h > 0}<rect x={BAR * (k - 0.5) + 0.15} y="0" width={BAR - 0.3} height={h} class="count" />{/if}
        {/each}
        <path d="M-1 0H{EDGE + 1}" class="axis" />
        <path d="M{TOTAL} 0V1.08" class="target" />
        <Text x={TOTAL} y={1.18} latex="20" size={14} color="var(--ink-teal-text)" />
        {#each [0, 10, 20, 30, 40, 50, 60] as x (x)}<Text {x} y={-0.31} latex={String(x)} size={14} />{/each}
        <polygon points="{average},0 {average - 8 * perPx},-0.15 {average + 8 * perPx},-0.15" class="balance" />
      </Mafs>
    </div>
  </div>

  <div class="buttons">
    <button type="button" onclick={() => sample(1)}>Draw a mask</button>
    <button type="button" onclick={() => sample(200)}>Draw 200</button>
  </div>
  <div class="sliders">
    <label>
      <span>chance to be dropped <Tex math="p" /> = {p.toFixed(1)}</span>
      <input type="range" min="0" max={MOST} step="0.1" bind:value={p} oninput={startOver} aria-label="Chance to be dropped" />
    </label>
  </div>
  <label class="switch">
    <input type="checkbox" bind:checked={scaled} onchange={startOver} />
    <span>Multiply the ones that are left by <Tex math={'\\frac{1}{1 - p}'} /></span>
  </label>

  <dl role="status">
    <div><dt>the sum this time</dt><dd>{fmt(last)}</dd></div>
    <div><dt>average of {sums.length === 1 ? '1 sum' : `${sums.length.toLocaleString('en-US')} sums`}</dt><dd>{fmt(average)}</dd></div>
    <div><dt>with nothing dropped</dt><dd>{TOTAL}</dd></div>
  </dl>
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
    font-variant-numeric: tabular-nums;
  }
  p, dl, dd { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }

  .numbers {
    display: grid;
    grid-template-columns: repeat(8, minmax(0, 1fr));
    gap: 0.4rem;
    height: 170px;
    padding: 0.8rem 0.8rem 0.5rem;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .one { display: flex; flex-direction: column; justify-content: end; align-items: center; min-width: 0; }
  .bar { width: min(100%, 44px); border-radius: var(--radius-sm) var(--radius-sm) 0 0; background: var(--ink-sea); }
  .one b { font-weight: 600; line-height: 1.7; }
  .gone .bar { background: none; border: 1.5px dashed var(--site-fg-muted); border-bottom: 0; opacity: 0.6; }
  .gone b { color: var(--site-fg-muted); font-weight: 400; }

  .caption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1rem; margin-bottom: 0.4rem; font-size: 0.9rem; color: var(--site-fg-muted); }
  .caption i { display: inline-block; margin-right: 0.45rem; border: 7px solid transparent; border-top: 0; border-bottom: 11px solid var(--ink-red); }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: 190px; }
  .stage path { fill: none; vector-effect: non-scaling-stroke; }
  .count { fill: var(--ink-sea); fill-opacity: 0.45; }
  .axis { stroke: var(--mafs-line-color); }
  .target { stroke: var(--ink-teal); stroke-width: 2.5; stroke-dasharray: 6 5; }
  .balance { fill: var(--ink-red); }

  .buttons { display: flex; flex-wrap: wrap; gap: 0.6rem; }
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
  .sliders label { display: grid; grid-template-columns: 15.5rem 1fr; align-items: center; }
  .switch { display: flex; align-items: center; gap: 0.7rem; cursor: pointer; }
  .switch input { flex: none; width: 1.35rem; height: 1.35rem; margin: 0; accent-color: var(--river); }

  dl { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.35rem; }
  dl div { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 1rem; align-items: baseline; }
  dd { font-size: 1.25rem; font-weight: 700; text-align: right; }

  @media (max-width: 30rem) {
    .numbers { gap: 0.25rem; padding-inline: 0.5rem; }
    .sliders label { grid-template-columns: 1fr; }
  }
</style>
