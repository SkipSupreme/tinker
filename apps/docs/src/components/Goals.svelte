<script lang="ts">
  /** What there is to find in a widget, ticked off as it gets found. The widget decides when, and celebrates. */
  interface Props {
    goals: { says: string; met: boolean }[];
    /** They're words the model reads, so they're set like code. */
    mono?: boolean;
  }
  let { goals, mono = false }: Props = $props();
</script>

<ul class={{ mono }}>
  {#each goals as { says, met } (says)}
    <li class={{ met }}><span class="tick" aria-hidden="true">✓</span>{says}<span class="sr-only">{met ? ', done' : ', not yet'}</span></li>
  {/each}
</ul>

<style>
  ul { display: flex; flex-wrap: wrap; gap: 0.4rem 1.5rem; margin: 0; padding: 0; list-style: none; }
  li { display: flex; align-items: baseline; gap: 0.45rem; margin: 0; }
  .mono li { font-family: var(--font-mono); }
  /* A pale tick and no circle around it. A circle is what you press in a question. */
  .tick { font-family: var(--font-body); font-weight: 700; color: color-mix(in srgb, var(--site-fg-muted) 40%, transparent); }
  .met, .met .tick { color: var(--ok-text); }
</style>
