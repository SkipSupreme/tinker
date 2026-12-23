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
  let scrolls = $state(false);
  function look(): void {
    scrolls = page.scrollHeight > page.clientHeight + 4;
    hasMore = page.scrollHeight - page.scrollTop - page.clientHeight > 4;
  }
  let grew = false;
  $effect(() => {
    void text;
    if (growing) page.scrollTop = page.scrollHeight;
    // The last letter is in, and whoever is reading along stays where they are.
    else if (!grew) page.scrollTop = 0;
    grew = growing;
    look();
  });
</script>

<svelte:window onresize={look} />

<!-- The keyboard has to be able to scroll it, when there is anything to scroll. -->
<div class="passage" class:more={hasMore} role="region" aria-label="What it wrote" tabindex={scrolls ? 0 : undefined} bind:this={page} onscroll={look}>{text}</div>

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
    -webkit-mask: linear-gradient(var(--site-fg) 75%, transparent);
    mask: linear-gradient(var(--site-fg) 75%, transparent);
  }
  /* A mask cuts off the ring around it too. */
  .more:focus-visible { -webkit-mask: none; mask: none; }
</style>
