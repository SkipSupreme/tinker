<script lang="ts">
  /** A sheet of paper for a model to write on. A long text scrolls. */
  import type { Snippet } from 'svelte';

  interface Props {
    children: Snippet;
    /** The part that scrolls. */
    sheet?: HTMLElement;
  }
  let { children, sheet = $bindable() }: Props = $props();
</script>

<div class="page">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="sheet" bind:this={sheet} role="group" aria-label="What it wrote" tabindex="0">{@render children()}</div>
</div>

<style>
  .page {
    padding: 0.8rem 1.1rem;
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .sheet {
    height: 6lh;
    overflow-y: auto;
    font-family: var(--font-display);
    font-size: 1.125rem;
    line-height: 1.6;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
