<script lang="ts">
  import type { Stop } from '../../lib/m18/train';
  import Passage from './Passage.svelte';

  /** What a model wrote at each stop of its training, with a slider through them. */
  interface Props {
    stops: Stop[];
    at?: number;
    /** It is still writing the last one. */
    growing?: boolean;
    /** Said where the page will be, for as long as there is none. */
    empty?: string;
    /** Said beside the slider while it is still at the start. */
    invite?: string;
    onslide?: () => void;
  }
  let { stops, at = $bindable(0), growing = false, empty = '', invite = '', onslide }: Props = $props();

  const id = $props.id();
  const last = $derived(stops.length - 1);
  const stop = $derived(stops[Math.min(at, last)]);
  const step = $derived((stop?.step ?? 0).toLocaleString('en-US'));
</script>

<div class="pages">
  <div class="page">
    {#if stop}<Passage text={stop.text} growing={growing && at === last} />{:else}<p class="empty">{empty}</p>{/if}
  </div>
  <!-- There from the start, so that nothing jumps when the first page comes. -->
  <div class={['controls', { waiting: !stop }]}>
    <label for={id}>{at === 0 && invite ? invite : `After ${step} steps`}</label>
    <input
      {id}
      type="range"
      min="0"
      max={Math.max(1, last)}
      disabled={last < 1}
      bind:value={at}
      oninput={() => onslide?.()}
      aria-valuetext={`${step} training steps`}
    />
    <span class="loss">{stop ? `loss ${stop.loss.toFixed(2)}` : ''}</span>
  </div>
</div>

<style>
  .page {
    height: 20rem;
    padding: clamp(1.25rem, 3vw, 2rem);
    font-size: clamp(1.05rem, 1.6vw, 1.25rem);
  }
  .empty {
    display: grid;
    height: 100%;
    margin: 0;
    place-items: center;
    text-align: center;
    text-wrap: balance;
    font-size: 1rem;
    color: var(--site-fg-muted);
  }
  .controls {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.5rem 1.25rem;
    padding: 1rem clamp(1.25rem, 3vw, 2rem) 1.25rem;
    border-top: 1px solid var(--demo-card-border);
  }
  .waiting { visibility: hidden; }
  label {
    min-width: 9.5rem;
    font-weight: 600;
  }
  .loss {
    min-width: 4.5rem;
    text-align: right;
    color: var(--site-fg-muted);
  }
  @media (max-width: 560px) {
    /* The chart, the page and the slider have to fit on one screen together. */
    .page { height: 13rem; }
    .controls { grid-template-columns: 1fr auto; }
    label { min-width: 0; }
    input { grid-column: 1 / -1; grid-row: 2; }
  }
</style>
