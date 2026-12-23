<script lang="ts">
  /** The same model made deeper and deeper, trained twice: once with the LayerNorm in front of every layer, once after every addition. */
  import LossChart from '../m18/LossChart.svelte';
  import { DEPTH_RUNS, EVERY, STEPS } from './depth-runs';
  import { COUNTING } from '../../lib/m18/text';

  const DEPTHS = [...new Set(DEPTH_RUNS.map((r) => r.blocks))];
  const PLACES = [
    { norm: 'front', name: 'in front', color: 'var(--ink-sea)' },
    { norm: 'after', name: 'after', color: 'var(--ink-red)' },
  ] as const;

  let depth = $state(0);
  let isWarm = $state(true);
  const blocks = $derived(DEPTHS[depth]);

  const pair = $derived(
    PLACES.map(({ norm, name, color }) => {
      const { loss, heldOut } = DEPTH_RUNS.find((r) => r.blocks === blocks && r.norm === norm && r.warmup === isWarm)!;
      return { norm, name, color, heldOut, values: everyStep(loss) };
    }),
  );

  /** One loss for every step, which is what the chart wants. Between two averages it goes straight. */
  function everyStep(averages: readonly number[]): number[] {
    return Array.from({ length: STEPS }, (_, step) => {
      const at = Math.min(averages.length - 1, Math.max(0, (step + 0.5) / EVERY - 0.5));
      const k = Math.min(averages.length - 2, Math.floor(at));
      return (averages[k] + (at - k) * (averages[k + 1] - averages[k])) / 100;
    });
  }
</script>

<div class="widget">
  <p class="try">Make the model deeper and watch the red one.</p>

  <label>
    <span>Blocks: <b>{blocks}</b></span>
    <input type="range" min="0" max={DEPTHS.length - 1} bind:value={depth} aria-valuetext="{blocks} blocks" />
  </label>

  <LossChart
    lines={pair.map(({ values, color }) => ({ values, color, plain: true }))}
    steps={STEPS}
    low={2}
    high={4.2}
    marks={[{ loss: COUNTING[0], name: 'only knows how common each letter is', short: 'only letter counts' }]}
    label="The training loss of the first {STEPS} steps with {blocks} blocks. {pair.map(({ name, heldOut }) => `LayerNorm ${name}: ends at ${heldOut.toFixed(2)}`).join('. ')}."
  />

  <div class="under">
    <ul>
      {#each pair as { norm, name, color, heldOut } (norm)}
        <li><i style:background={color}></i>LayerNorm {name} <b>{heldOut.toFixed(2)}</b></li>
      {/each}
    </ul>
    <button type="button" aria-pressed={isWarm} onclick={() => (isWarm = !isWarm)}>warmup</button>
  </div>
  <p class="note">Real runs, {STEPS} steps each. The numbers are the loss on text they never trained on.</p>
</div>

<style>
  .widget {
    display: grid;
    gap: 0.9rem;
    padding: clamp(0.9rem, 2.5vw, 1.4rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
    font-variant-numeric: tabular-nums;
  }
  .widget > :global(*) { min-width: 0; }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .note { font-size: 0.875rem; color: var(--site-fg-muted); }
  label { display: grid; }
  label b { color: var(--ink-orange-text); }
  .under { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem 1.5rem; }
  ul { display: flex; flex-wrap: wrap; gap: 0.25rem 1.5rem; margin: 0; padding: 0; list-style: none; }
  li { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
  li i { width: 1.25rem; height: 0.25rem; border-radius: 2px; }
  button {
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  button:hover { border-color: var(--river); }
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }
</style>
