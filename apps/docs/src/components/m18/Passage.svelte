<script lang="ts">
  /** Something a model wrote. It fills its box, scrolls, and fades at the bottom while there is more. */
  interface Props {
    text: string;
    /** Being written right now, so the newest line stays in sight. */
    growing?: boolean;
  }
  const { text, growing = false }: Props = $props();

  let page: HTMLElement;
  let hasMore = $state(false);
  const look = () => (hasMore = page.scrollHeight - page.scrollTop - page.clientHeight > 4);
  $effect(() => {
    void text;
    page.scrollTop = growing ? page.scrollHeight : 0;
    look();
  });
</script>

<svelte:window onresize={look} />

<!-- The keyboard has to be able to scroll it. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="passage" class:more={hasMore} role="region" aria-label="What it wrote" tabindex="0" bind:this={page} onscroll={look}>{text}</div>

<style>
  .passage {
    height: 100%;
    overflow-y: auto;
    font-family: var(--font-display);
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .more {
    -webkit-mask: linear-gradient(black 75%, transparent);
    mask: linear-gradient(black 75%, transparent);
  }
</style>
