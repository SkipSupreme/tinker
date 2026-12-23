<script lang="ts">
  import { onMount } from 'svelte';
  import { fingerprint } from '../../lib/m18/model';
  import { Run } from '../../lib/m18/run.svelte';
  import { readSeed, RECIPE } from '../../lib/m18/train';
  import LossChart from '../m18/LossChart.svelte';

  const STEPS = 60;
  const PANES = [
    { name: 'First', color: 'var(--ink-sea)' },
    { name: 'Second', color: 'var(--ink-red)' },
  ];
  const runs = [new Run(), new Run()];
  onMount(() => () => runs.forEach((run) => run.abandon()));
  let seeds = $state(['hamlet', 'hamlet']);
  /** What came out, once both are done. */
  let result = $state.raw<{ seeds: string[]; marks: string[]; same: number; all: number } | null>(null);

  const busy = $derived(runs.some((r) => r.busy));
  const steps = $derived(runs[0].steps + runs[1].steps);
  const failed = $derived(runs.find((r) => r.phase === 'no-gpu' || r.phase === 'failed')?.phase);
  const differ = $derived(readSeed(seeds[0]) !== readSeed(seeds[1]));

  async function train(): Promise<void> {
    result = null;
    for (const run of runs) run.abandon();
    const used = seeds.map(readSeed);
    seeds = [...used];
    // One after the other, so neither has to share the GPU.
    for (const [i, run] of runs.entries()) {
      await run.start({ ...RECIPE, seed: used[i], steps: STEPS, warmup: 20 }, [STEPS]);
      if (run.phase !== 'finished') return;
    }
    const [a, b] = runs.map((r) => r.weights!);
    result = {
      seeds: used,
      marks: await Promise.all([fingerprint(a), fingerprint(b)]),
      same: a.reduce((n, w, i) => n + Number(Object.is(w, b[i])), 0),
      all: a.length,
    };
  }

  /** Swaps the last vowel for another, or puts it back. */
  function oneLetter(): void {
    const [first] = seeds;
    const other = first.replace(/[aeiou](?=[^aeiou]*$)/, (v) => 'eioua'['aeiou'.indexOf(v)]);
    seeds[1] = differ ? first : other === first ? `${first}s` : other;
  }

  /** Splits a text where it first stops matching the other one. */
  function parted(text: string, other: string): [string, string] {
    let i = 0;
    while (i < text.length && text[i] === other[i]) i++;
    return [text.slice(0, i), text.slice(i)];
  }
  const texts = $derived(runs.map((r) => r.stops[0]?.text ?? ''));
  const count = (n: number) => n.toLocaleString('en-US');
</script>

<div class="widget">
  <form onsubmit={(e) => { e.preventDefault(); void train(); }}>
    {#each PANES as { name, color }, i (name)}
      <label>
        <span><i class={{ dashed: i === 1 }} style:color></i>{name} seed</span>
        <input type="text" bind:value={seeds[i]} maxlength="40" disabled={busy} autocomplete="off" autocapitalize="off" spellcheck="false" />
      </label>
    {/each}
    <div class="buttons">
      <button class="button plain" disabled={busy}>{busy ? 'Training' : 'Train both'}</button>
      <button type="button" class="button quiet" disabled={busy} onclick={oneLetter}>{differ ? 'Make them match' : 'Change one letter'}</button>
    </div>
  </form>

  <LossChart
    label={`The loss of both models over ${STEPS} steps`}
    lines={[
      { values: runs[0].loss, color: PANES[0].color, plain: true },
      { values: runs[1].loss, color: PANES[1].color, plain: true, dashed: true },
    ]}
    steps={STEPS}
    version={steps}
    low={2.5}
    high={4.4}
    height={200}
  />

  <div class="texts">
    {#each PANES as { name, color }, i (name)}
      {@const [same, rest] = parted(texts[i], result ? texts[1 - i] : texts[i])}
      <figure style:--edge={color}>
        <p>{same}<mark>{rest}</mark></p>
        <figcaption>{#if result}"{result.seeds[i]}", fingerprint <span class="num">{result.marks[i]}</span>{:else}After <span class="num">{count(runs[i].steps)}</span> of {STEPS} steps{/if}</figcaption>
      </figure>
    {/each}
  </div>

  <p class="says" role="status">
    {#if failed === 'no-gpu'}
      This browser won't let a page use the GPU, so it can't train these. In one that does, two runs from the same seed end with the same fingerprint every time.
    {:else if failed}
      {runs.find((r) => r.phase === 'failed')?.problem}
    {:else if result && result.same === result.all}
      "{result.seeds[0]}" and "{result.seeds[1]}" gave you the same model. All {count(result.all)} weights match, down to the last bit.
    {:else if result}
      "{result.seeds[0]}" and "{result.seeds[1]}" gave you two different models. {result.same === 0 ? `Not one of the ${count(result.all)} weights is the same.` : `Of the ${count(result.all)} weights, ${count(result.same)} are the same.`}
    {:else if busy}
      Each one trains for {STEPS} steps and then writes a little.
    {:else}
      Train both from the same seed first. Then change one letter and do it again.
    {/if}
  </p>
</div>

<style>
  .widget {
    display: grid;
    gap: 1rem;
    padding: clamp(1rem, 3vw, 1.5rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
  }
  form { display: flex; flex-wrap: wrap; gap: 0.75rem 1.25rem; }
  label { display: grid; flex: 1 1 8rem; gap: 0.3rem; font-weight: 600; font-size: 0.9375rem; }
  label span { display: flex; align-items: center; gap: 0.5rem; }
  label i { flex: none; width: 21px; border-top: 3px solid; }
  label .dashed { border-top-style: dashed; }
  input {
    width: 100%;
    min-height: 48px;
    padding: 0.5rem 0.75rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--input-bg);
    color: var(--site-fg);
    font-size: 1rem;
  }
  .buttons { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem; }
  .texts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem 1.25rem; }
  figure {
    display: grid;
    grid-template-rows: 1fr auto;
    gap: 0.5rem;
    margin: 0;
    padding: 0.9rem 1rem;
    border-top: 3px solid var(--edge);
    border-radius: var(--radius-sm) var(--radius-sm) var(--radius-lg) var(--radius-lg);
    background: var(--demo-stage);
  }
  figure p {
    height: 7.5em;
    margin: 0;
    overflow: hidden;
    font-family: var(--font-display);
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  mark { background: color-mix(in srgb, var(--ink-sun) 38%, transparent); color: inherit; }
  figcaption { font-size: 0.875rem; overflow-wrap: anywhere; color: var(--site-fg-muted); }
  .num { font-variant-numeric: tabular-nums; }
  .says { min-height: 3.2em; margin: 0; }
  @media (max-width: 560px) {
    .texts { grid-template-columns: minmax(0, 1fr); }
    figure p { height: 6em; }
  }
</style>
