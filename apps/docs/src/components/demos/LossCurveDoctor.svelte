<script lang="ts">
  /**
   * Two ways to catch a model that learned its examples and nothing else. A curve that
   * gets more and more numbers to work with, and five real training runs to name and treat.
   */
  import { Mafs, Text } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import LossChart from '../m18/LossChart.svelte';
  import { fitCurve, heightAt, TEN, tenPoints, typicalMiss } from './curve-fit';
  import { clamp, fmt } from './row-vectors';
  import { drawn, ending, heldOut, highest, lowest } from './run-chart';
  import { RUNS, type RunName } from './training-runs';

  interface Props {
    /**
     * runs  five runs of the real model, most of them with something wrong
     * fit   a curve fitted to ten points, and ten new points to try it on
     */
    show?: 'runs' | 'fit';
  }
  let { show = 'runs' }: Props = $props();

  // runs
  const SHAPES = {
    clean: { name: 'Clean fit', means: 'nothing is wrong' },
    over: { name: 'Overfitting', means: 'it learns its own text by heart' },
    under: { name: 'Underfitting', means: "it can't get any better" },
    spike: { name: 'Divergence', means: 'it was fine until it blew up' },
    dead: { name: 'Dead', means: "it isn't learning at all" },
  };
  type Shape = keyof typeof SHAPES;
  interface Case {
    run: RunName;
    shape: Shape;
    /** Where to look, for someone who guessed wrong. */
    hint: string;
    /** Said once they have named it. */
    why: string;
    /** A real run with that change. Without one, the same run with its lowest dot marked. */
    tries: { name: string; run?: RunName; says: string }[];
  }
  const CASES: Case[] = [
    {
      run: 'little',
      shape: 'over',
      hint: 'Follow the dots, not only the line. Which way do they go after the first few hundred steps?',
      why: 'It only had 20,000 characters to read, a fiftieth of the text. By the end it has been through them 200 times and knows them by heart. On anything else it does worse than a blind guess.',
      tries: [
        { name: 'Give it more to read', run: 'full', says: 'This time it had all of the text. If you can get more data, get more data.' },
        { name: 'Add dropout', run: 'littleDropout', says: "A fifth of its numbers get deleted at every step, and that makes it a lot harder to learn a text by heart. That's in the next lesson." },
        { name: 'Stop at the lowest dot', says: "This one is free. Save the model whenever the held-out loss reaches a new low, and keep the last one you saved. It's called early stopping." },
      ],
    },
    {
      run: 'zeros',
      shape: 'dead',
      hint: 'Has the loss moved at all?',
      why: 'Every weight in it started at 0. That makes every slope 0 as well, so no step goes anywhere. 4.17 is what a blind guess between 65 characters scores.',
      tries: [
        { name: 'Raise the learning rate', run: 'zerosFast', says: 'Ten times as fast, and it still goes nowhere. Ten times 0 is 0.' },
        { name: 'Start from random weights', run: 'full', says: "Now there are slopes to follow. When a loss doesn't move at all, don't touch the learning rate. Look for the reason that nothing gets through." },
      ],
    },
    {
      run: 'full',
      shape: 'clean',
      hint: 'Are the dots still coming down at the end? How far are they from the line?',
      why: "The line and the dots come down together, and at the end they're 0.17 apart. A small gap like that is normal. Any model does a bit better on text it has read.",
      tries: [
        { name: 'Add dropout anyway', run: 'dropout', says: 'There was nothing to cure, so all it does is hold the model back.' },
      ],
    },
    {
      run: 'tiny',
      shape: 'under',
      hint: 'How far apart are the line and the dots? And is either of them any good?',
      why: "The line and the dots stay together, so it isn't memorizing. It's as bad on its own text as on any other. This one has 1,848 numbers where yours has 206,016, and they can't hold what there is to learn.",
      tries: [
        { name: 'Make the model bigger', run: 'full', says: 'With 206,016 numbers it has the room.' },
        { name: 'Train three times as long', run: 'tinyLong', says: 'That helps a little. The curve was nearly level already.' },
        { name: 'Add dropout', run: 'tinyDropout', says: "That's medicine for the other illness. This model was short of numbers to begin with." },
      ],
    },
    {
      run: 'wild',
      shape: 'spike',
      hint: 'Follow the line all the way to the right. What does it do after step 350?',
      why: "Its learning rate went up with every step, and by step 370 it was seven times yours. We'd also taken out clipping, and LayerNorm, which is what lesson 4 is about. One step went too far and the next ones went further. The loss got to 36,000, and at step 410 there was no number left.",
      tries: [
        { name: 'Lower the learning rate', run: 'wildSlower', says: "The rate still climbs, but only a tenth as high. That's slower at first, and nothing jumps." },
        { name: 'Clip the slopes', run: 'wildClipped', says: "It hangs on, and gets worse all the same. Clipping protects you from the odd slope that's far too steep. It can't make up for a learning rate that's far too high." },
        { name: 'Try other random numbers', run: 'wildAgain', says: "It lasts a little longer, and then the same thing happens. It wasn't bad luck." },
      ],
    },
  ];

  let at = $state(0);
  let named = $state<(Shape | undefined)[]>(CASES.map(() => undefined));
  let tried = $state<(number | undefined)[]>(CASES.map(() => undefined));
  let verdict = $state<HTMLElement>();
  const now = $derived(CASES[at]);
  const solved = $derived(CASES.map((one, i) => named[i] === one.shape));
  const pick = $derived(tried[at]);
  const attempt = $derived(pick === undefined ? undefined : now.tries[pick]);
  const before = $derived(RUNS[now.run]);
  const shown = $derived(attempt?.run ? RUNS[attempt.run] : before);
  const stops = $derived(attempt !== undefined && !attempt.run);
  /** Room for a loss that goes up to 5. One that goes up to a million has to leave the chart. */
  const top = $derived(Math.min(8, Math.max(4.4, highest(before), highest(shown)) + 0.2));
  const dots = $derived(heldOut(shown).filter(({ loss }) => loss <= top));
  const was = $derived(ending(before));
  const is = $derived(stops ? heldOut(before)[lowest(before)].loss : ending(shown));
  /** What the treatment did to the loss at the end. */
  const change = $derived.by(() => {
    if (is === null) return 'It breaks off again.';
    if (was === null) return `This time it gets to the end, at ${fmt(is, 2)}.`;
    return fmt(was, 2) === fmt(is, 2) ? `It stays at ${fmt(is, 2)}.` : `${fmt(was, 2)} becomes ${fmt(is, 2)}.`;
  });

  function name(shape: Shape): void {
    named[at] = shape;
    if (shape === now.shape && verdict) celebrateCorrect(verdict);
  }

  // fit
  let count = $state(1);
  let turn = $state(0);
  /** The sizes they have looked at. The second chart fills in as they go. */
  let visited = $state(Array.from({ length: TEN }, (_, k) => k === 0));
  const points = $derived(tenPoints(turn === 0 ? 'ten points' : `ten points ${turn}`));
  const fits = $derived(Array.from({ length: TEN }, (_, k) => {
    const numbers = fitCurve(points.seen, k + 1);
    return { numbers, seen: typicalMiss(numbers, points.seen), fresh: typicalMiss(numbers, points.fresh) };
  }));
  const fit = $derived(fits[count - 1]);
  /** Far outside the chart it doesn't matter how far. */
  const curve = $derived(`M${Array.from({ length: 241 }, (_, k) => -1.04 + (2.08 * k) / 240).map((x) => `${x} ${clamp(heightAt(fit.numbers, x), -9, 9)}`).join('L')}`);
  const misses = $derived([
    { ink: 'sea', name: 'typical miss on its ten points', now: fit.seen, all: fits.map((f) => f.seen) },
    { ink: 'teal', name: 'typical miss on ten new ones', now: fit.fresh, all: fits.map((f) => f.fresh) },
  ]);
  const looked = $derived(visited.flatMap((yes, k) => (yes ? [k] : [])));
  let charts = $state<HTMLDivElement>();
  function look(): void {
    visited[count - 1] = true;
  }
  /** Counts when the slider is let go, and only once they have seen what more numbers do. */
  function settle(): void {
    const best = fits.reduce((b, f, k) => (f.fresh < fits[b].fresh ? k : b), 0);
    if (count - 1 === best && visited[TEN - 1] && charts) celebrateCorrect(charts);
  }

  // Drawing
  let [wide, narrow] = $state([400, 240]);
  const TALL = 260;
  const dot = (px: number, units: number, across: number) => (px * units) / across;
</script>

<div class="widget">
  {#if show === 'runs'}
    <p class="try">Five training runs. What's wrong with each, and what would you do about it?</p>

    <div class="tabs" role="group" aria-label="Which run">
      {#each CASES as { run }, i (run)}
        <button type="button" aria-label="Run {i + 1}{solved[i] ? ', solved' : ''}" aria-pressed={i === at} onclick={() => (at = i)}><span class="word">Run</span> {i + 1}{#if solved[i]}<span class="tick">✓</span>{/if}</button>
      {/each}
    </div>

    <div>
      <LossChart
        label="Run {at + 1}: the loss on held-out text starts at {fmt(dots[0].loss, 2)} and {is === null ? 'then leaves the chart' : `ends at ${fmt(ending(shown) ?? is, 2)}`}"
        lines={[...(attempt?.run ? [{ values: drawn(before, top), color: 'var(--site-fg-muted)', faint: true }] : []), { values: drawn(shown, top), color: 'var(--ink-sea)' }]}
        steps={shown.steps}
        {dots}
        chosen={stops ? lowest(before) : -1}
        marks={[{ loss: Math.log(65), name: '' }]}
        low={0}
        high={top}
        height={240}
      />
      <ul class="legend">
        <li><i class="line"></i>loss while training</li>
        <li><i class="spot"></i>loss on text it never trains on</li>
        <li><i class="dashes"></i>a blind guess</li>
        {#if attempt?.run}<li><i class="line grey"></i>before</li>{/if}
      </ul>
    </div>

    {#if !solved[at]}
      <fieldset>
        <legend>What do you see?</legend>
        {#each Object.entries(SHAPES) as [shape, { name: called, means }] (shape)}
          <button type="button" class="option" class:wrong={named[at] === shape} aria-pressed={named[at] === shape} onclick={() => name(shape as Shape)}><b>{called}</b> {means}</button>
        {/each}
      </fieldset>
    {:else if now.tries.length > 0}
      <fieldset>
        <legend>What would you try?</legend>
        {#each now.tries as { name: called }, i (called)}
          <button type="button" class="option" aria-pressed={tried[at] === i} onclick={() => (tried[at] = i)}>{called}</button>
        {/each}
      </fieldset>
    {/if}

    <p class="verdict" role="status" bind:this={verdict}>
      {#if attempt}<strong>{change}</strong> {attempt.says}
      {:else if solved[at]}<strong>{SHAPES[now.shape].name}.</strong> {now.why}
      {:else if named[at]}<strong>Not that one.</strong> {now.hint}{/if}
    </p>
  {:else}
    <p class="try">Give the curve more and more numbers to work with. When does it do best on the teal points?</p>

    <div class="split" bind:this={charts}>
      <div>
        <p class="caption"><span><i class="spot sea"></i>the ten it was fitted to</span><span><i class="spot"></i>ten new ones</span></p>
        <div class="stage" bind:clientWidth={wide}>
          <Mafs width={420} height={TALL} viewBox={{ x: [-1.08, 1.08], y: [-1.3, 2.5] }} preserveAspectRatio={false} label="A curve fitted to ten points, and ten new points it never saw">
            <path d="M-1.08 0H1.08M0 -1.3V2.5" class="axis" />
            <path d={curve} class="curve" />
            {#each points.fresh as [x, y], k (k)}<ellipse cx={x} cy={y} rx={dot(4.5, 2.16, wide)} ry={dot(4.5, 3.8, TALL)} class="teal" />{/each}
            {#each points.seen as [x, y], k (k)}<ellipse cx={x} cy={y} rx={dot(5.5, 2.16, wide)} ry={dot(5.5, 3.8, TALL)} class="sea" />{/each}
          </Mafs>
        </div>
      </div>
      <div>
        <p class="caption"><span>typical miss, for every size you tried</span></p>
        <div class="stage" bind:clientWidth={narrow}>
          <Mafs width={260} height={TALL} viewBox={{ x: [-0.6, 10.7], y: [-0.17, 1.12] }} preserveAspectRatio={false} label="How far off the curve is on both sets of points, by how many numbers it has">
            {#each [0, 0.5, 1] as y (y)}
              <path d="M0.4 {y}H10.7" class="grid" />
              <Text x={-0.1} {y} latex={String(y)} size={14} />
            {/each}
            {#each [1, 4, 7, 10] as x (x)}<Text {x} y={-0.1} latex={String(x)} size={14} />{/each}
            <path d="M{count} 0V1.12" class="here" />
            {#each misses as { ink, all } (ink)}
              {#if looked.length > 1}<path d="M{looked.map((k) => `${k + 1} ${Math.min(9, all[k])}`).join('L')}" class="misses" stroke="var(--ink-{ink})" />{/if}
              {#each looked as k (k)}<ellipse cx={k + 1} cy={Math.min(9, all[k])} rx={dot(4, 11.3, narrow)} ry={dot(4, 1.29, TALL)} class={ink} />{/each}
            {/each}
          </Mafs>
        </div>
      </div>
    </div>

    <div class="sliders">
      <label>
        <span>numbers in the curve: {count}</span>
        <input type="range" min="1" max={TEN} step="1" bind:value={count} oninput={look} onchange={settle} aria-label="Numbers in the curve" />
      </label>
    </div>

    <dl role="status">
      {#each misses as { ink, name: called, now: miss } (ink)}
        <div><dt><i class="spot {ink}"></i>{called}</dt><dd>{fmt(miss, 2)}</dd></div>
      {/each}
    </dl>
    <button type="button" class="again" onclick={() => turn++}>Ten other points</button>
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

  button {
    border: 1.5px solid var(--input-border);
    background: var(--demo-card);
    color: var(--site-fg);
    cursor: pointer;
  }
  button:hover { border-color: var(--river); }
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }
  .tabs { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.5rem; }
  .tabs button { min-height: 44px; padding: 0.4rem 0.3rem; border-radius: var(--radius-md); font-weight: 600; }
  .tick { margin-left: 0.35rem; }

  .legend { display: flex; flex-wrap: wrap; gap: 0.25rem 1.25rem; margin: 0.5rem 0 0; padding: 0; list-style: none; font-size: 0.9rem; color: var(--site-fg-muted); }
  .legend li { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
  .line { width: 18px; height: 3px; border-radius: 2px; background: var(--ink-sea); }
  .grey { background: var(--site-fg-muted); opacity: 0.55; }
  .dashes { width: 22px; border-top: 2px dashed var(--site-fg-muted); opacity: 0.7; }
  .spot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: var(--ink-teal); }
  .spot.sea { background: var(--ink-sea); }
  dt .spot, .caption .spot { margin-right: 0.45rem; }

  fieldset { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.6rem; margin: 0; padding: 0; border: 0; }
  legend { margin-bottom: 0.6rem; padding: 0; font-weight: 600; }
  .option { display: block; min-height: 44px; margin: 0; padding: 0.6rem 0.9rem; border-radius: var(--radius-md); text-align: left; line-height: 1.4; }
  .option b { display: block; }
  .option.wrong[aria-pressed='true'] { border-color: var(--ink-red); background: var(--demo-card); color: var(--site-fg); }
  .verdict { min-height: 3.2em; line-height: 1.6; }

  .split { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 0.9rem 1.4rem; }
  .caption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1rem; margin-bottom: 0.4rem; font-size: 0.9rem; color: var(--site-fg-muted); }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: 260px; }
  .stage path { fill: none; vector-effect: non-scaling-stroke; }
  .axis { stroke: var(--mafs-line-color); }
  .grid { stroke: var(--mafs-grid-color); }
  .curve { stroke: var(--ink-sea); stroke-width: 2.5; stroke-linejoin: round; }
  .misses { stroke-width: 2.5; stroke-linejoin: round; }
  .here { stroke: var(--ink-orange); stroke-width: 1.5; stroke-dasharray: 5 5; }
  ellipse.sea { fill: var(--ink-sea); }
  ellipse.teal { fill: var(--ink-teal); }

  .sliders label { display: grid; grid-template-columns: 13rem 1fr; align-items: center; font-variant-numeric: tabular-nums; }
  dl { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.35rem; }
  dl div { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 1rem; align-items: baseline; }
  dd { font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; }
  .again { justify-self: start; padding: 0.4rem 1rem; border-radius: var(--radius-pill); font-weight: 600; }

  @media (max-width: 34rem) {
    .split, fieldset { grid-template-columns: minmax(0, 1fr); }
    .sliders label { grid-template-columns: 1fr; }
    .word { display: none; }
  }
</style>
