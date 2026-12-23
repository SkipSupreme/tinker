<script lang="ts">
  import { onMount } from 'svelte';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { BROKEN, BROKEN_STOPS, FAULTS, type Fault } from '../../lib/m18/broken';
  import recorded from '../../lib/m18/reference-run.json';
  import { Run } from '../../lib/m18/run.svelte';
  import type { RunLog } from '../../lib/m18/train';
  import LossChart from '../m18/LossChart.svelte';
  import Passage from '../m18/Passage.svelte';

  const run = new Run();
  onMount(() => () => run.abandon());
  let at = $state(0);
  /** The runs that have finished, by number. */
  let logs = $state.raw<Record<number, RunLog>>({});
  let guesses = $state<Record<number, Fault | undefined>>({});
  let isRecorded = $state(false);
  let verdict = $state<HTMLElement>();

  const broken = $derived(BROKEN[at]);
  const shown = $derived<RunLog>(logs[at] ?? { recipe: broken.recipe, loss: run.loss, stops: run.stops });
  const done = $derived(at in logs);
  const guess = $derived(guesses[at]);
  const solved = (i: number) => guesses[i] === BROKEN[i].fault;
  const highest = $derived.by(() => {
    void run.steps;
    return Math.max(4.4, ...shown.loss.filter(Number.isFinite), ...shown.stops.map((s) => s.loss)) + 0.3;
  });
  // Line breaks are worth seeing here. One of these models writes nothing else.
  const text = $derived(shown.stops.at(-1)?.text.replaceAll('\n', '↵\n') ?? '');

  async function train(): Promise<void> {
    const which = at;
    const { recipe } = broken;
    if (!(await run.start(recipe, BROKEN_STOPS))) return;
    if (run.phase === 'finished' || run.phase === 'blownUp') logs = { ...logs, [which]: run.log };
    else if (run.phase === 'no-gpu') {
      const { default: runs } = await import('../../lib/m18/broken-runs.json');
      isRecorded = true;
      logs = Object.fromEntries(runs.entries());
    }
    if (run.phase !== 'failed') run.abandon();
  }

  function choose(i: number): void {
    run.abandon();
    at = i;
  }

  function say(fault: Fault): void {
    guesses[at] = fault;
    if (fault === broken.fault && verdict) celebrateCorrect(verdict);
  }
</script>

<div class="widget">
  <div class="tabs" role="group" aria-label="Which broken run">
    {#each BROKEN as { fault }, i (fault)}
      <button type="button" class="tab" aria-pressed={i === at} onclick={() => choose(i)}>
        Run {i + 1}{#if solved(i)}<span class="tick" aria-label="solved">✓</span>{/if}
      </button>
    {/each}
  </div>

  <div>
    <LossChart
      label={done ? `Run ${at + 1}: its loss while training ends at ${shown.loss.at(-1)?.toFixed(2)}, and on held-out text at ${shown.stops.at(-1)?.loss.toFixed(2)}` : `Run ${at + 1}, not trained yet`}
      lines={[
        { values: recorded.loss, color: 'var(--site-fg-muted)', faint: true },
        { values: shown.loss, color: 'var(--ink-red)' },
      ]}
      steps={broken.recipe.steps}
      version={run.steps}
      dots={shown.stops}
      marks={[{ loss: Math.log(65), name: 'guessing at random' }]}
      low={0}
      high={highest}
      height={230}
    />
    <ul class="legend">
      <li><i class="line"></i>loss while training</li>
      <li><i class="spot"></i>loss on text it never trains on</li>
      <li><i class="line grey"></i>a healthy run</li>
    </ul>
  </div>

  <figure>
    <figcaption>{text ? 'What it writes' : 'What it writes will show up here'}</figcaption>
    <div class="text"><Passage {text} growing={run.isWriting} /></div>
  </figure>

  {#if !done}
    <div class="row">
      <button type="button" class="button plain" disabled={run.busy} onclick={train}>{run.busy ? 'Training' : 'Train it'}</button>
      <span class="note" role="status">
        {#if run.phase === 'failed'}{run.problem}{:else if run.phase === 'starting'}Getting your GPU ready.{:else if run.busy}Watch the line, the dots and the text.{:else}Something is wrong with this recipe. It takes 300 steps to show.{/if}
      </span>
    </div>
  {:else}
    <fieldset>
      <legend>What's wrong with it?</legend>
      {#each Object.entries(FAULTS) as [fault, { name }] (fault)}
        <button
          type="button"
          class="fault"
          class:right={solved(at) && fault === guess}
          class:wrong={!solved(at) && fault === guess}
          disabled={solved(at)}
          aria-pressed={fault === guess}
          onclick={() => say(fault as Fault)}
        >{name}</button>
      {/each}
    </fieldset>
    <p class="verdict" role="status" bind:this={verdict}>
      {#if solved(at)}<strong>That's it.</strong> {broken.why}
      {:else if guess}<strong>Not that.</strong> {FAULTS[guess].does} {broken.look}
      {:else if isRecorded}This browser won't let a page use the GPU, so these are recordings.{/if}
    </p>
  {/if}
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
  .tabs { display: grid; grid-template-columns: repeat(auto-fit, minmax(4.4em, 1fr)); gap: 0.5rem; }
  .tab { position: relative; white-space: nowrap; }
  .tab, .fault {
    min-height: 44px;
    padding: 0.4rem 0.6rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  .tab[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }
  /* On the corner, so that the tab stays the size it was. */
  .tick {
    position: absolute;
    top: -0.45rem;
    right: -0.3rem;
    display: grid;
    width: 1.35rem;
    height: 1.35rem;
    place-items: center;
    border: 1.5px solid var(--ok);
    border-radius: 50%;
    background: var(--demo-card);
    color: var(--site-fg);
    font-size: 0.75rem;
  }
  .legend { display: flex; flex-wrap: wrap; gap: 0.25rem 1.25rem; margin: 0.5rem 0 0; padding: 0; list-style: none; font-size: 0.875rem; color: var(--site-fg-muted); }
  .legend li { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
  .legend i { flex: none; }
  .line { width: 18px; height: 3px; border-radius: 2px; background: var(--ink-red); }
  .grey { background: var(--site-fg-muted); opacity: 0.55; }
  .spot { width: 9px; height: 9px; margin-inline: 4.5px; border-radius: 50%; background: var(--ink-teal); }
  figure { margin: 0; padding: 0.9rem 1rem; border-radius: var(--radius-lg); background: var(--demo-stage); border: 1px solid var(--demo-card-border); }
  figcaption { font-size: 0.875rem; color: var(--site-fg-muted); }
  .text { height: 9em; margin-top: 0.4rem; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem; }
  .note { color: var(--site-fg-muted); }
  fieldset { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.6rem; margin: 0; padding: 0; border: 0; }
  legend { margin-bottom: 0.6rem; padding: 0; font-weight: 600; }
  .fault { padding: 0.6rem 0.9rem; text-align: left; line-height: 1.35; }
  .fault:disabled { cursor: default; }
  .fault:disabled:not(.right) { opacity: 0.55; }
  .fault.right { border-color: var(--ok); background: color-mix(in srgb, var(--ok) 14%, var(--demo-card)); }
  .fault.wrong { border-color: var(--ink-red); }
  .verdict { min-height: 4.8em; margin: 0; }
  @media (max-width: 560px) {
    fieldset { grid-template-columns: minmax(0, 1fr); }
    .text { height: 7.5em; }
  }
</style>
