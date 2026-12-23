<script lang="ts">
  /**
   * What happens when big weights cost something. First to a curve with ten
   * numbers in it, then to a single weight, where the cost turns out to be a prior.
   */
  import { Mafs, MovablePoint, Tex, Text, type Constraint, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { fitCurve, heightAt, TEN, tenPoints, typicalMiss } from './curve-fit';
  import { clamp, fmt, tenths } from './row-vectors';

  interface Props {
    /**
     * curve  ten numbers fitted to ten points, and a price on big ones
     * prior  one weight, with the loss on top and the same thing as probabilities below
     */
    show?: 'curve' | 'prior';
  }
  let { show = 'prior' }: Props = $props();

  // curve
  const PRICES = [0, 1e-7, 1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 0.1, 1, 10];
  let notch = $state(0);
  let turn = $state(0);
  const price = $derived(PRICES[notch]);
  const points = $derived(tenPoints(turn === 0 ? 'ten points' : `ten points ${turn}`));
  const numbers = $derived(fitCurve(points.seen, TEN, price));
  const biggest = $derived(Math.max(...numbers.map(Math.abs)));
  const misses = $derived([
    { ink: 'sea', name: 'typical miss on its ten points', miss: typicalMiss(numbers, points.seen) },
    { ink: 'teal', name: 'typical miss on ten new ones', miss: typicalMiss(numbers, points.fresh) },
  ]);
  const inWords = $derived(price === 0 ? 'nothing' : price < 1e-3 ? `10 to the power ${Math.round(Math.log10(price))}` : String(price));
  /** Far outside the chart it doesn't matter how far. */
  const curve = $derived(`M${Array.from({ length: 241 }, (_, k) => -1.04 + (2.08 * k) / 240).map((x) => `${x} ${clamp(heightAt(numbers, x), -9, 9)}`).join('L')}`);
  const short = (w: number) => fmt(w, Math.abs(w) < 9.95 ? 2 : Math.abs(w) < 99.5 ? 1 : 0);

  // prior
  let kind = $state<'square' | 'size'>('square');
  let pull = $state(0.5);
  let wanted = $state(2);
  const parts = $derived({
    data: (w: number) => (w - wanted) ** 2 / 2,
    cost: (w: number) => (kind === 'square' ? (pull * w * w) / 2 : pull * Math.abs(w)),
  });
  const total = (w: number) => parts.data(w) + parts.cost(w);
  /** Where the slope of the total is 0, or the corner at 0 if the slope never gets there. */
  const best = $derived(kind === 'square' ? wanted / (1 + pull) : Math.sign(wanted) * Math.max(0, Math.abs(wanted) - pull));
  const lines = $derived([
    { ink: 'sea', f: parts.data, top: parts.data(wanted) },
    { ink: 'red', f: parts.cost, top: 0 },
    { ink: 'teal', f: total, top: total(best) },
  ]);
  /** Steps of a hundredth of the way, so that 0 is one of them and the corner stays sharp. */
  const ACROSS: Vec2 = [-3, 4];
  const along = (f: (w: number) => number) => `M${Array.from({ length: 141 }, (_, k) => (k - 60) / 20).map((w) => `${w} ${f(w)}`).join('L')}`;
  const onAxis: Constraint = ([w]) => [clamp(tenths(w), -2.5, 3.5), 0];
  let stage = $state<HTMLDivElement>();
  /** Counts when the slider is let go. A weight that was 0 all along is no discovery. */
  const look = () => best === 0 && wanted !== 0 && stage && celebrateCorrect(stage);

  // Drawing
  let width = $state(400);
  const dot = (rx: number, units: number, px: number) => (rx * units) / px;
</script>

{#snippet axis(y: number)}
  {#each [-3, -2, -1, 0, 1, 2, 3, 4] as w (w)}{#if w > ACROSS[0] && w < ACROSS[1]}<Text x={w} {y} latex={String(w)} size={14} />{/if}{/each}
{/snippet}

<div class="widget">
  {#if show === 'curve'}
    <p class="try">This curve has ten numbers in it. Make big ones cost more and more. What happens to the curve, and to the numbers?</p>

    <div class="split">
      <div>
        <p class="caption"><span><i class="dot sea"></i>the ten it was fitted to</span><span><i class="dot teal"></i>ten new ones</span></p>
        <div class="stage" bind:clientWidth={width}>
          <Mafs width={420} height={260} viewBox={{ x: [-1.08, 1.08], y: [-1.3, 2.5] }} preserveAspectRatio={false} label="A curve fitted to ten points, and ten new points it never saw">
            <path d="M-1.08 0H1.08M0 -1.3V2.5" class="axis" />
            <path d={curve} class="line" stroke="var(--ink-sea)" />
            {#each points.fresh as [x, y], k (k)}<ellipse cx={x} cy={y} rx={dot(4.5, 2.16, width)} ry={dot(4.5, 3.8, 260)} fill="var(--ink-teal)" />{/each}
            {#each points.seen as [x, y], k (k)}<ellipse cx={x} cy={y} rx={dot(5.5, 2.16, width)} ry={dot(5.5, 3.8, 260)} fill="var(--ink-sea)" />{/each}
          </Mafs>
        </div>
      </div>
      <div>
        <p class="caption"><span>the ten numbers in it</span></p>
        <dl class="numbers">
          {#each numbers as w, k (k)}
            <div><dt><Tex math={k === 0 ? '1' : k === 1 ? 'x' : `x^${k}`} /></dt><dd class:big={Math.abs(w) >= 10}>{short(w)}</dd></div>
          {/each}
        </dl>
      </div>
    </div>

    <div class="sliders">
      <label>
        <span>price <Tex math="\lambda" /> = {#if price === 0}0{:else if price < 1e-3}<Tex math={`10^{${Math.round(Math.log10(price))}}`} />{:else}{price}{/if}</span>
        <input type="range" min="0" max={PRICES.length - 1} step="1" bind:value={notch} aria-label="Price of big numbers" aria-valuetext={inWords} />
      </label>
    </div>

    <dl role="status">
      <div><dt>the biggest number</dt><dd>{short(biggest)}</dd></div>
      {#each misses as { ink, name, miss } (ink)}
        <div><dt><i class="dot {ink}"></i>{name}</dt><dd>{fmt(miss, 2)}</dd></div>
      {/each}
    </dl>
    <button type="button" class="again" onclick={() => turn++}>Ten other points</button>
  {:else}
    <p class="try">Can you get the best weight to be exactly 0, without moving the orange point there?</p>

    <div class="chips" role="group" aria-label="What a weight costs">
      <span>a weight costs</span>
      <button type="button" aria-pressed={kind === 'square'} onclick={() => (kind = 'square')}>its square</button>
      <button type="button" aria-pressed={kind === 'size'} onclick={() => (kind = 'size')}>its size</button>
    </div>

    <div bind:this={stage}>
      <p class="caption">
        <span>the loss</span>
        <span class="key"><span><i class="sea"></i>from the data</span> <span><i class="red"></i>from the price</span> <span><i class="teal"></i>together</span></span>
      </p>
      <div class="stage">
        <Mafs width={740} height={230} viewBox={{ x: ACROSS, y: [-1.3, 6.4] }} preserveAspectRatio={false} label="Three losses for every value of one weight: from the data, from the price, and together">
          <path d="M{ACROSS[0]} 0H{ACROSS[1]}M0 0V6.4" class="axis" />
          {@render axis(-0.75)}
          <path d="M{best} -0.25V6.4" class="best" />
          {#each lines as { ink, f } (ink)}<path d={along(f)} class="line" stroke="var(--ink-{ink})" />{/each}
          <MovablePoint bind:x={wanted} y={0} constrain={onAxis} color="var(--ink-orange)" label="The weight the data wants" />
        </Mafs>
      </div>
      <p class="caption lower">
        <span>the same as chances, <Tex math={'e^{-\\text{loss}}'} /></span>
        <span class="key"><span><i class="sea"></i>likelihood</span> <span><i class="red"></i>prior</span> <span><i class="teal"></i>posterior</span></span>
      </p>
      <div class="stage">
        <Mafs width={740} height={170} viewBox={{ x: ACROSS, y: [-0.24, 1.12] }} preserveAspectRatio={false} label="The same three as probabilities, all drawn equally tall">
          <path d="M{ACROSS[0]} 0H{ACROSS[1]}" class="axis" />
          {@render axis(-0.14)}
          <path d="M{best} -0.05V1.12" class="best" />
          {#each lines as { ink, f, top } (ink)}<path d={along((w) => Math.exp(top - f(w)))} class="line" stroke="var(--ink-{ink})" />{/each}
        </Mafs>
      </div>
    </div>

    <div class="sliders">
      <label>
        <span>price <Tex math="\lambda" /> = {fmt(pull)}</span>
        <input type="range" min="0" max="4" step="0.1" bind:value={pull} onchange={look} aria-label="Price of a big weight" />
      </label>
    </div>

    <dl role="status">
      <div><dt><i class="dot orange"></i>the weight the data wants</dt><dd>{fmt(wanted)}</dd></div>
      <div><dt><i class="teal"></i>the best weight overall</dt><dd>{best === 0 ? 'exactly 0' : fmt(best, 2)}</dd></div>
    </dl>
  {/if}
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
  .lower { margin-top: 0.8rem; }
  .split { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 0.9rem 1.4rem; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; }
  .split .stage :global(svg) { height: 260px; }
  .stage path { fill: none; vector-effect: non-scaling-stroke; }
  .axis { stroke: var(--mafs-line-color); }
  .line { stroke-width: 2.5; stroke-linejoin: round; }
  .best { stroke: var(--ink-teal); stroke-width: 1.5; stroke-dasharray: 5 5; }

  i { display: inline-block; width: 18px; height: 3px; margin-right: 0.4rem; border-radius: 2px; vertical-align: middle; background: var(--ink-sea); }
  .key { display: flex; flex-wrap: wrap; gap: 0 0.9rem; }
  i.dot { width: 10px; height: 10px; border-radius: 50%; }
  i.red { background: var(--ink-red); }
  i.teal { background: var(--ink-teal); }
  i.orange { background: var(--ink-orange); }

  dl { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.35rem; }
  dl div { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 1rem; align-items: baseline; }
  dd { font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; }
  .numbers { gap: 0.1rem; padding: 0.6rem 1rem; border-radius: var(--radius-lg); background: var(--demo-stage); }
  .numbers dd { font-weight: 400; }
  .numbers .big { font-weight: 700; color: var(--ink-red-text); }

  .chips { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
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
  .again { justify-self: start; }

  .sliders label { display: grid; grid-template-columns: 9.5rem 1fr; align-items: center; }

  @media (max-width: 34rem) {
    .split { grid-template-columns: minmax(0, 1fr); }
    .numbers { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.1rem 1.6rem; }
    .sliders label { grid-template-columns: 1fr; }
  }
</style>
