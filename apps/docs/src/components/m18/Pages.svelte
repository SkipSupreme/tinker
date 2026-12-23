<script lang="ts">
  import type { Stop } from '../../lib/m18/train';

  /** What a model wrote at each stop of its training, with a slider through them. */
  interface Props {
    stops: Stop[];
    at?: number;
    /** What it is writing at this moment. */
    writing?: string;
    /** Said beside the slider while it is still at the start. */
    invite?: string;
    onslide?: () => void;
  }
  let { stops, at = $bindable(0), writing = '', invite = '', onslide }: Props = $props();

  const id = $props.id();
  const stop = $derived(stops[Math.min(at, stops.length - 1)]);
  const count = (n: number) => n.toLocaleString('en-US');
</script>

<div class="pages">
  <p class="page">{writing || (stop?.text ?? '')}</p>
  <div class="controls">
    <label for={id}>{at === 0 && invite ? invite : `After ${count(stop?.step ?? 0)} steps`}</label>
    <input
      {id}
      type="range"
      min="0"
      max={Math.max(1, stops.length - 1)}
      disabled={stops.length < 2}
      bind:value={at}
      oninput={() => onslide?.()}
      aria-valuetext={`${count(stop?.step ?? 0)} training steps`}
    />
    <span class="loss">{stop ? `loss ${stop.loss.toFixed(2)}` : ''}</span>
  </div>
</div>

<style>
  .page {
    height: 20rem;
    margin: 0;
    padding: clamp(1.25rem, 3vw, 2rem);
    overflow: hidden;
    font-family: var(--font-display);
    font-size: clamp(1.05rem, 1.6vw, 1.25rem);
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    -webkit-mask: linear-gradient(black 78%, transparent);
    mask: linear-gradient(black 78%, transparent);
  }
  .controls {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.5rem 1.25rem;
    padding: 1rem clamp(1.25rem, 3vw, 2rem) 1.25rem;
    border-top: 1px solid var(--demo-card-border);
    font-variant-numeric: tabular-nums;
  }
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
    .controls { grid-template-columns: 1fr auto; }
    label { min-width: 0; }
    input { grid-column: 1 / -1; grid-row: 2; }
  }
</style>
