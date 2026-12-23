<script lang="ts">
  /** The otter looks in when a question has been open for a while, and offers its hint. */
  import { fly } from 'svelte/transition';
  import { prefersReducedMotion } from 'svelte/motion';
  import { announce } from '../../lib/celebrate';
  import { TINKER_EVENT, type StuckDetail } from '../../lib/events';

  let showHint = $state<StuckDetail['showHint']>(null);

  $effect(() => {
    const onStuck = (e: Event) => {
      showHint = (e as CustomEvent<StuckDetail>).detail.showHint;
      if (showHint) announce('There is a hint for this question, if you want it.');
    };
    window.addEventListener(TINKER_EVENT.stuck, onStuck);
    return () => window.removeEventListener(TINKER_EVENT.stuck, onStuck);
  });
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (showHint = null)} />

{#if showHint}
  <div class="offer" data-hint-offer transition:fly={{ y: 90, duration: prefersReducedMotion.current ? 0 : 320 }}>
    <img src="/otter/peek.webp" alt="" />
    <button type="button" class="button plain" onclick={() => showHint?.()}>Want a hint?</button>
    <button type="button" class="no" aria-label="No thanks" onclick={() => (showHint = null)}>
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2 2l12 12M14 2L2 14" /></svg>
    </button>
  </div>
{/if}

<style>
  .offer {
    position: fixed;
    left: max(1rem, env(safe-area-inset-left));
    bottom: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    padding-bottom: 1rem;
  }
  img {
    align-self: flex-end;
    height: 76px;
    margin: 0 0.6rem -1rem 0;
  }
  .no {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--site-fg-muted);
    cursor: pointer;
  }
  .no path {
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
  }
</style>
