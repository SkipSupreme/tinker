<script lang="ts">
  import { theRun as run } from '../../lib/m18/the-run.svelte';

  /** How their model is getting along, for someone who has read on. The panel at the top trains it. */
  const stop = $derived(run.stops.at(-1));
  const isOver = $derived(run.phase === 'finished');
  const isQuiet = $derived(!stop || !(run.busy || isOver));
  /** The first lines it wrote itself, under the name we gave it. */
  const wrote = $derived(stop?.text.split('\n').slice(1).filter(Boolean).slice(0, 2).join('\n') ?? '');
  const count = (n: number) => n.toLocaleString('en-US');
</script>

<!-- Empty until there is something to say, and it never says anything about a run that failed. -->
<div class="meanwhile" data-quiet={isQuiet || undefined}>
  {#if stop && !isQuiet}
    <p>
      {#if isOver}Your model is done. This is what it writes now:{:else}Meanwhile, your model is at step {count(run.steps)} of {count(run.recipe.steps)}. At step {count(stop.step)} it wrote:{/if}
    </p>
    <blockquote>{wrote}</blockquote>
  {/if}
</div>

<style>
  .meanwhile {
    margin-block: 0 1.25rem;
    padding: 0.9rem 1.1rem;
    border-radius: var(--radius-lg);
    background: var(--band-river);
  }
  [data-quiet] { height: 1px; margin: 0; padding: 0; background: none; }
  p { margin: 0; font-size: 0.9375rem; color: var(--site-fg-muted); }
  blockquote {
    min-height: 3em;
    margin: 0.35rem 0 0;
    padding: 0;
    border: 0;
    font-family: var(--font-display);
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
