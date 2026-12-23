<script lang="ts">
  /** The otter looks in when a question has been open for a while, and offers its hint. */
  import { fly } from 'svelte/transition';
  import { prefersReducedMotion } from 'svelte/motion';
  import peek from '../../assets/otter/peek.webp?url';
  import { announce } from '../../lib/celebrate';
  import { TINKER_EVENT, type StuckDetail } from '../../lib/events';

  let showHint = $state<StuckDetail['showHint']>(null);
  let offer: HTMLDivElement | undefined = $state();
  /** Once is an answer for the whole lesson. The hint is still there under every question. */
  let isDeclined = false;
  /** What had the focus before the offer got it. */
  let before: EventTarget | null = null;

  function dismiss() {
    const goBack = offer?.contains(document.activeElement);
    showHint = null;
    isDeclined = true;
    if (goBack && before instanceof HTMLElement) before.focus({ preventScroll: true });
  }

  $effect(() => {
    const onStuck = (e: Event) => {
      showHint = isDeclined ? null : (e as CustomEvent<StuckDetail>).detail.showHint;
      if (showHint) announce('There is a hint for this question, if you want it.');
    };
    window.addEventListener(TINKER_EVENT.stuck, onStuck);
    return () => window.removeEventListener(TINKER_EVENT.stuck, onStuck);
  });
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && showHint && dismiss()} />

{#if showHint}
  <div
    class="offer"
    data-hint-offer
    bind:this={offer}
    onfocusin={(e) => offer?.contains(e.relatedTarget as Node | null) || (before = e.relatedTarget)}
    transition:fly={{ y: 90, duration: prefersReducedMotion.current ? 0 : 320 }}
  >
    <img src={peek} alt="" />
    <button type="button" class="button plain" onclick={() => showHint?.()}>Want a hint?</button>
    <button type="button" class="no" aria-label="No thanks" onclick={dismiss}>
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2 2l12 12M14 2L2 14" /></svg>
    </button>
  </div>
{/if}

<style>
  .offer {
    position: fixed;
    left: max(0.75rem, env(safe-area-inset-left));
    bottom: max(0.75rem, env(safe-area-inset-bottom));
    z-index: 20;
    display: flex;
    align-items: center;
    padding: 0.5rem 0.25rem 0.5rem 0.75rem;
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
  }
  /* The otter looks over the edge of the card. */
  img {
    align-self: flex-end;
    height: 72px;
    margin: -1.25rem 0.6rem -0.5rem 0;
  }
  /* So that the end of the page can still be scrolled out from under it. */
  :global(body:has([data-hint-offer]) .lesson) { padding-bottom: 6rem; }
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
