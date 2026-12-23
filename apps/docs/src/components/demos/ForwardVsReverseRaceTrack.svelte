<script lang="ts">
  /**
   * Two ways to get the slope of every weight, in real time: nudge the weights one
   * by one, or make one trip back. Both get to run the network 60 times a second.
   */
  import { prefersStillness } from '../../lib/celebrate';

  const PER_SECOND = 60;
  /** The last one is the transformer at the end of the course. */
  const SIZES = [1, 10, 1000, 206_016];
  const STEPS = 2000;

  let weights = $state(1000);
  let seconds = $state(0);
  let racing = $state(false);

  const lanes = $derived(
    [
      { says: 'Nudge every weight', cost: 'up and down, so 2 runs for each', runs: 2 * weights, ink: 'red' },
      { says: 'One trip back', cost: '1 run forward, and the trip costs about 2 more', runs: 3, ink: 'teal' },
    ].map((lane) => ({ ...lane, done: Math.min(lane.runs, Math.floor(seconds * PER_SECOND + 1e-6)) })),
  );
  const [nudging, back] = $derived(lanes);
  const wait = $derived(nudging.runs / PER_SECOND);
  const over = $derived(lanes.every((lane) => lane.done === lane.runs));

  const count = (n: number) => n.toLocaleString('en-US');
  function clock(s: number): string {
    if (s < 10) return `${s.toFixed(s < 1 ? 2 : 1)} seconds`;
    if (s < 90) return `${Math.round(s)} seconds`;
    const minutes = Math.round(s / 60);
    return minutes < 60 ? `${minutes} minutes` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  }

  $effect(() => {
    if (!racing) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function run(now) {
      seconds = Math.max(0, now - start) / 1000;
      if (over) racing = false;
      else frame = requestAnimationFrame(run);
    });
    return () => cancelAnimationFrame(frame);
  });
  function go() {
    if (racing) return void (racing = false);
    // Someone who asked for less motion sees how things stand after five seconds.
    if (prefersStillness()) seconds = Math.min(5, Math.max(wait, 0.05));
    else [seconds, racing] = [0, true];
  }
  function pick(next: number) {
    [weights, seconds, racing] = [next, 0, false];
  }
</script>

<div class="widget">
  <p class="try">How many weights does the network have? Pick, and race.</p>
  <div class="chips" role="group" aria-label="Number of weights">
    {#each SIZES as size (size)}
      <button type="button" class="chip" aria-pressed={size === weights} onclick={() => pick(size)}>{count(size)}</button>
    {/each}
  </div>

  <div class="lanes">
    {#each lanes as { says, cost, runs, done, ink } (says)}
      <div class="lane">
        <p><b>{says}</b> <span class="muted">{cost}</span></p>
        <div class="track"><div style:width="{(100 * done) / runs}%" style:background="var(--ink-{ink})"></div></div>
        <p class="muted"><span class="number">{count(done)}</span> of {count(runs)} runs</p>
      </div>
    {/each}
  </div>

  <div class="row">
    <button type="button" class="button plain" onclick={go}>{racing ? 'Stop' : 'Race'}</button>
    <p class="status" role="status" aria-busy={racing}><span>
      {#if over && weights === 1}
        Nudging wins. With one weight there's nothing to save.
      {:else if over}
        Nudging took {clock(wait)}. The trip back took {clock(back.runs / PER_SECOND)}.
      {:else if back.done < back.runs && seconds > 0}
        They're off.
      {:else if seconds > 0}
        The trip back has every slope. Nudging has <span class="number">{clock(wait - seconds)}</span> to go.
      {:else}
        Either way, the network runs {PER_SECOND} times a second.
      {/if}
      {#if weights === SIZES.at(-1) && seconds > 0}
        And that's one step of training. All {count(STEPS)} would take {Math.round((STEPS * wait) / 86_400)} days.
      {/if}
    </span></p>
  </div>
</div>

<style>
  .widget {
    display: grid;
    gap: 0.9rem;
    padding: clamp(0.9rem, 2.5vw, 1.4rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
  }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .muted { font-size: 0.9375rem; color: var(--site-fg-muted); }
  .number { font-variant-numeric: tabular-nums; }

  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .chip {
    min-width: 3.25rem;
    min-height: 2.75rem;
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  .chip:hover { border-color: var(--river); }
  .chip[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  .lanes { display: grid; gap: 1rem; padding: 1rem; border-radius: var(--radius-lg); background: var(--demo-stage); }
  .lane { display: grid; gap: 0.35rem; }
  .lane b { margin-right: 0.4rem; }
  .track { height: 1.25rem; border-radius: var(--radius-pill); background: var(--site-surface); box-shadow: inset 0 0 0 1px var(--input-border); overflow: hidden; }
  .track div { height: 100%; }

  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 1.25rem; }
  .status { flex: 1 1 18rem; min-height: 3.2rem; display: grid; align-content: center; }
</style>
