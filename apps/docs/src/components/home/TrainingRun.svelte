<script lang="ts">
  /**
   * What the capstone model writes as it trains. Every word of it came from a
   * real run of the engine in lib/m18, recorded by scripts/m18/record-run.mjs.
   */
  import run from './training-run.json';

  let at = $state(0);
  const stop = $derived(run.stops[at]);
  const count = (n: number) => n.toLocaleString('en-US');
</script>

<div class="run">
  <p class="page" aria-live="polite">{stop.text}</p>
  <div class="controls">
    <label for="training-steps">{at === 0 ? 'Drag to train it' : `After ${count(stop.step)} steps`}</label>
    <input
      id="training-steps"
      type="range"
      min="0"
      max={run.stops.length - 1}
      bind:value={at}
      aria-valuetext={`${count(stop.step)} training steps`}
    />
    <span class="loss">loss {stop.loss.toFixed(2)}</span>
  </div>
</div>

<style>
  .run {
    border-radius: var(--radius-card);
    border: 1px solid var(--demo-card-border);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
  }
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
  .loss { color: var(--site-fg-muted); }
  @media (max-width: 560px) {
    .controls { grid-template-columns: 1fr auto; }
    label { min-width: 0; }
    input { grid-column: 1 / -1; grid-row: 2; }
  }
</style>
