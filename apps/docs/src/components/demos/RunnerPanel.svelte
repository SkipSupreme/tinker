<script lang="ts">
  import { onMount } from 'svelte';
  import recorded from '../../lib/m18/reference-run.json';
  import { fileName, keepModel, savedModel, toFile } from '../../lib/m18/saved';
  import { COUNTING } from '../../lib/m18/text';
  import { theRun as run } from '../../lib/m18/the-run.svelte';
  import { readSeed, RECIPE, type Recipe, type RunLog } from '../../lib/m18/train';
  import LossChart from '../m18/LossChart.svelte';
  import Pages from '../m18/Pages.svelte';

  const MARKS = [
    { loss: Math.log(65), name: 'guessing at random' },
    { loss: COUNTING[0], name: 'knowing which letters are common' },
    { loss: COUNTING[1], name: 'counting pairs of letters' },
    { loss: COUNTING[2], name: 'counting threes', short: 'threes' },
    { loss: COUNTING[3], name: 'counting fours', short: 'fours' },
  ].map(({ loss, name, short = name }) => ({ loss, name: `${name}, ${loss.toFixed(2)}`, short: `${short}, ${loss.toFixed(2)}` }));

  let recipe = $state<Recipe>({ ...RECIPE });
  /** The run behind the model in this browser. */
  let earlier = $state.raw<RunLog | null>(null);
  /** We have looked for one. Until then nobody can say that their model knows nothing. */
  let hasLooked = $state(false);
  let kept = $state<Blob | null>(null);
  let saving = $state<'under way' | 'done' | 'refused'>('under way');
  let at = $state(0);
  let following = $state(true);

  const isSaving = $derived(run.phase === 'finished' && saving === 'under way');
  const isOurs = $derived(run.phase === 'no-gpu');
  const shown = $derived<RunLog | null>(run.phase === 'idle' ? earlier : isOurs ? recorded : run.phase === 'failed' && !run.stops.length ? null : { recipe: run.recipe, loss: run.loss, stops: run.stops });
  const stops = $derived(shown?.stops ?? []);
  const changed = $derived(recipe.lr !== RECIPE.lr || recipe.steps !== RECIPE.steps || recipe.batch !== RECIPE.batch);
  const percent = $derived(Math.floor((100 * run.steps) / run.recipe.steps));
  const label = $derived.by(() => {
    if (!shown) return `The loss of a run we recorded. In ${count(recorded.loss.length)} steps it went from ${recorded.loss[0].toFixed(1)} down to ${lately(recorded.loss).toFixed(1)} on the text it trained on, and ${recorded.stops.at(-1)!.loss.toFixed(1)} on text it never saw.`;
    // The list of losses grows in place, and only this says when.
    void run.steps;
    return `Loss over ${count(shown.loss.length)} steps of training, now ${run.phase === 'blownUp' ? 'not a number' : (shown.loss.at(-1)?.toFixed(2) ?? 'unknown')}`;
  });

  $effect(() => {
    if (following) at = Math.max(0, stops.length - 1);
  });

  // The tab says how far along it is, for anyone reading something else meanwhile.
  let title = '';
  $effect(() => {
    if (!title) title = document.title;
    document.title = run.busy ? `${percent}% trained` : title;
    return () => (document.title = title);
  });

  onMount(() => {
    void savedModel().then((saved) => {
      if (run.phase === 'idle') earlier = saved?.run ?? null;
      hasLooked = true;
    });
    return () => run.abandon();
  });

  async function start(): Promise<void> {
    following = true;
    kept = null;
    saving = 'under way';
    recipe.seed = readSeed(recipe.seed);
    const isMine = await run.start({ ...recipe, warmup: Math.min(RECIPE.warmup, recipe.steps / 10) });
    if (!isMine || run.phase !== 'finished' || !run.weights) return;
    const log = run.log;
    let isStored = false;
    try {
      kept = await toFile(run.weights, log);
      isStored = await keepModel(kept, log);
    } finally {
      saving = isStored ? 'done' : 'refused';
    }
    if (isStored) earlier = log;
  }

  /** Only when the browser won't keep it. The next lessons can download it otherwise. */
  let link = $state.raw<{ href: string; download: string } | null>(null);
  $effect(() => {
    if (!kept || saving !== 'refused') return;
    const href = URL.createObjectURL(kept);
    link = { href, download: fileName(run.recipe.seed, run.steps) };
    return () => {
      URL.revokeObjectURL(href);
      link = null;
    };
  });
  const count = (n: number) => n.toLocaleString('en-US');
  /** One step's loss jumps around too much to name. */
  const lately = (loss: number[]) => loss.slice(-50).reduce((a, b) => a + b) / 50;
  function timeLeft(seconds: number | null): string {
    if (seconds === null) return '';
    if (seconds < 8) return 'A few seconds left.';
    if (seconds < 90) return `About ${Math.ceil(seconds / 10) * 10} seconds left.`;
    return `About ${Math.round(seconds / 60)} minutes left.`;
  }
  const rate = (lr: number) => String(Number(lr.toPrecision(2)));
  function look(stop: number): void {
    at = stop;
    following = stop === stops.length - 1;
  }
  const recipeLine = ({ seed, steps }: Recipe, done: number) => `seed "${seed}", ${count(done)}${done < steps ? ` of ${count(steps)}` : ''} steps`;
</script>

<svelte:window onbeforeunload={(e) => (run.busy || isSaving) && e.preventDefault()} />

<div class="widget">
  <div class="top">
    <LossChart
      {label}
      lines={[
        ...(isOurs ? [] : [{ values: recorded.loss, color: 'var(--site-fg-muted)', faint: true }]),
        ...(shown ? [{ values: shown.loss, color: 'var(--ink-sea)' }] : []),
      ]}
      steps={shown?.recipe.steps ?? recipe.steps}
      version={run.steps}
      dots={stops}
      chosen={at}
      onpick={look}
      marks={MARKS}
    />
    <ul class="legend">
      {#if shown}
        <li><i class="line sea"></i>loss while training</li>
        <li><i class="spot"></i>loss on text it never trains on</li>
      {/if}
      {#if !isOurs}<li><i class="line grey"></i>a run we recorded</li>{/if}
    </ul>
  </div>

  <div class="written">
    <Pages
      {stops}
      bind:at
      growing={run.isWriting}
      empty={run.busy ? 'Its first page is on the way.' : hasLooked ? 'Your model will write here. Right now it knows nothing, not even that words exist.' : ''}
      onslide={() => look(at)}
    />
  </div>

  <div class="bottom">
    <p class="says" role="status">
      {#if run.phase === 'starting'}
        Fetching Shakespeare and getting your GPU ready.
      {:else if run.phase === 'paused'}
        Paused at step {count(run.steps)}.
      {:else if run.phase === 'finished'}
        {#if saving === 'under way'}Trained. Saving it now.{:else if saving === 'done'}Trained. It's saved in this browser, and the next lessons will use it.{:else}Trained. This browser won't store it, so download it if you want to keep it.{/if}
      {:else if run.phase === 'blownUp'}
        It blew up. At step {count(run.steps)} the loss stopped being a number, which is what happens when the steps are too big. This model wasn't saved. Try a smaller learning rate.
      {:else if run.phase === 'no-gpu'}
        This browser won't let a page use the GPU, so this is the run we recorded. Drag the slider to watch it learn. To train your own, open this page in an up-to-date Chrome, Edge, Safari or Firefox.
      {:else if run.phase === 'failed'}
        {run.problem}
      {:else if run.phase === 'idle' && earlier}
        This is the model you trained earlier, {recipeLine(earlier.recipe, earlier.loss.length)}.
      {/if}
    </p>
    {#if run.phase === 'running'}
      <p class="says">Step <span class="count">{count(run.steps)}</span> of {count(run.recipe.steps)}. {timeLeft(run.secondsLeft)}</p>
    {/if}

    {#if run.busy}
      <div class="row">
        {#if run.phase === 'paused'}
          <button type="button" class="button plain" onclick={() => run.carryOn()}>Carry on</button>
        {:else}
          <button type="button" class="button plain" disabled={run.phase !== 'running'} onclick={() => run.pause()}>Pause</button>
        {/if}
        <button type="button" class="button quiet" disabled={run.steps === 0} onclick={() => run.finishHere()}>Stop here and keep it</button>
        <button type="button" class="button quiet" onclick={() => run.abandon()}>Throw it away</button>
      </div>
    {:else if isOurs}
      <div><button type="button" class="button quiet" onclick={start}>Look for a GPU again</button></div>
    {:else}
      <form class="row" onsubmit={(e) => { e.preventDefault(); void start(); }}>
        <label class="seed">
          Seed
          <input type="text" bind:value={recipe.seed} maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" />
        </label>
        <button class="button plain" disabled={isSaving}>{shown ? 'Train another' : run.phase === 'failed' ? 'Start again' : 'Train it'}</button>
        {#if link}<a class="button quiet" {...link}>Download it</a>{/if}
      </form>
      {#if changed}<p class="mine">The next run has your recipe: a learning rate of {rate(recipe.lr)}, {count(recipe.steps)} steps, and {recipe.batch} pieces of text per step.</p>{/if}
      <details>
        <summary>Change the recipe</summary>
        <div class="recipe">
          <label>
            Learning rate
            <select bind:value={recipe.lr}>
              {#each [0.0003, 0.001, 0.003, 0.01, 0.03] as lr (lr)}<option value={lr}>{rate(lr)}</option>{/each}
            </select>
          </label>
          <label>
            Steps
            <select bind:value={recipe.steps}>
              {#each [500, 1000, 2000, 5000] as steps (steps)}<option value={steps}>{count(steps)}</option>{/each}
            </select>
          </label>
          <label>
            Pieces of text per step
            <select bind:value={recipe.batch}>
              {#each [8, 16, 32, 64] as batch (batch)}<option value={batch}>{batch}</option>{/each}
            </select>
          </label>
          <button type="button" class="button quiet" disabled={!changed} onclick={() => Object.assign(recipe, { lr: RECIPE.lr, steps: RECIPE.steps, batch: RECIPE.batch })}>Back to ours</button>
        </div>
        <p class="reads">Each step reads {count(recipe.batch * 64)} characters and guesses what comes after every one of them.</p>
      </details>
    {/if}
  </div>
</div>

<style>
  .widget {
    overflow: hidden;
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
  }
  .top { padding: clamp(1rem, 3vw, 1.5rem) clamp(0.75rem, 3vw, 1.5rem) 1rem; }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.25rem;
    margin: 0.5rem 0 0;
    padding: 0;
    list-style: none;
    font-size: 0.875rem;
    color: var(--site-fg-muted);
  }
  .legend li { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
  .line { width: 18px; height: 3px; border-radius: 2px; }
  .sea { background: var(--ink-sea); }
  .grey { background: var(--site-fg-muted); opacity: 0.55; }
  .legend i { flex: none; }
  .spot { width: 9px; height: 9px; margin-inline: 4.5px; border-radius: 50%; background: var(--ink-teal); }
  .written { border-top: 1px solid var(--demo-card-border); background: var(--demo-stage); }
  .bottom {
    display: grid;
    gap: 0.75rem;
    padding: 1.25rem clamp(1rem, 3vw, 1.5rem);
    border-top: 1px solid var(--demo-card-border);
  }
  .says { margin: 0; }
  .says:empty { display: none; }
  .count { font-variant-numeric: tabular-nums; }
  .row { display: flex; flex-wrap: wrap; align-items: end; gap: 0.75rem 1.25rem; }
  .row .button { align-self: end; }
  label { display: grid; gap: 0.3rem; font-weight: 600; font-size: 0.9375rem; }
  .seed { flex: 0 1 14rem; }
  input[type='text'], select {
    width: 100%;
    min-height: 48px;
    padding: 0.5rem 0.75rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--input-bg);
    color: var(--site-fg);
    font-weight: 400;
    font-size: 1rem;
  }
  details { border-top: 1px solid var(--demo-card-border); padding-top: 0.75rem; }
  summary { width: fit-content; cursor: pointer; font-weight: 600; color: var(--river); }
  .recipe { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); align-items: end; gap: 0.75rem 1.25rem; padding-top: 0.75rem; }
  .recipe .button { justify-self: start; }
  .reads, .mine { margin: 0; font-size: 0.9375rem; color: var(--site-fg-muted); }
  .reads { margin-top: 1rem; }
</style>
