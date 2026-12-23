<script lang="ts">
  /**
   * Which characters go through the model each time it writes another one.
   * Without a cache it's all of them, every time. With a cache it's only the
   * newest, because the keys and values of the others are kept.
   */
  import { encode, nameOf } from '../../lib/m18/text';

  const LETTERS = encode('to be or not').map(nameOf);
  const LAST = LETTERS.length;

  let steps = $state(3);
  const again = $derived((steps * (steps - 1)) / 2);
</script>

{#snippet triangle(isCached: boolean)}
  <div class="grid" aria-hidden="true">
    {#each LETTERS as letter, i (i)}<span class={{ unread: i >= steps }}>{letter}</span>{/each}
    {#each LETTERS as _, row (row)}
      {#each LETTERS as _, i (i)}
        <i class={{ fresh: row < steps && i === row, again: row < steps && i < row && !isCached, kept: row < steps && i < row && isCached }}></i>
      {/each}
    {/each}
  </div>
{/snippet}

<div class="widget">
  <p class="try">Write the text one character at a time. How much of the work is the model doing over again?</p>

  <label>
    <span>Steps <b>{steps}</b></span>
    <input type="range" min="1" max={LAST} bind:value={steps} />
  </label>

  <div class="both">
    <section>
      <h4>No cache</h4>
      {@render triangle(false)}
      <p class="total"><strong>{steps + again}</strong> characters read</p>
    </section>
    <section>
      <h4>With a cache</h4>
      {@render triangle(true)}
      <p class="total"><strong>{steps}</strong> characters read</p>
    </section>
  </div>

  <ul class="legend">
    <li><i class="fresh"></i>new</li>
    <li><i class="again"></i>done over again</li>
    <li><i class="kept"></i>kept from before</li>
  </ul>

  <p class="sr-only" role="status">After {steps} steps the model has read {steps + again} characters without a cache, {again} of them over again, and {steps} with a cache.</p>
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
  }
  .widget > * { min-width: 0; }
  p, h4 { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  label { display: grid; gap: 0.25rem; font-weight: 600; }
  label b { margin-left: 0.4rem; font-variant-numeric: tabular-nums; }
  input { width: 100%; }

  .both { display: grid; grid-template-columns: 1fr 1fr; gap: clamp(0.75rem, 4vw, 2rem); }
  section { display: grid; gap: 0.5rem; min-width: 0; }
  h4 { font-family: var(--font-body); font-size: 1rem; font-weight: 600; }
  .grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 2px; }
  .grid span { font-family: var(--font-mono); font-size: clamp(0.75rem, 2vw, 1rem); font-weight: 700; text-align: center; }
  .grid .unread { color: var(--site-fg-muted); font-weight: 400; }
  .grid i { aspect-ratio: 1; border-radius: 2px; background: var(--demo-stage); }
  .grid .fresh, .legend .fresh { background: var(--ink-sea); }
  .grid .again, .legend .again { background: var(--ink-red); }
  .grid .kept, .legend .kept { background: color-mix(in srgb, var(--ink-sea) 32%, var(--demo-stage)); }
  .total { display: grid; }
  strong { font-size: 1.6rem; line-height: 1.2; font-variant-numeric: tabular-nums; }

  .legend { display: flex; flex-wrap: wrap; gap: 0.25rem 1.25rem; margin: 0; padding: 0; list-style: none; }
  .legend li { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
  .legend i { width: 1rem; height: 1rem; border-radius: 2px; }
</style>
