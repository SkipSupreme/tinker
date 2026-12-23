<script lang="ts">
  /**
   * Stops the trained model early. The stream goes through the last LayerNorm and the
   * token table after every block, as if there were no more blocks, and out comes a
   * guess for the next letter. People call this the logit lens.
   */
  import { onMount } from 'svelte';
  import { M18_CONFIG } from '../../lib/m18/engine/config';
  import type { ModelParamData } from '../../lib/m18/engine/core';
  import { encode, nameOf } from '../../lib/m18/text';
  import { trainedModel } from './attention';
  import { pieces, running, scores } from './stream';
  import { softmax } from './surprise';

  const { contextLen, vocabSize } = M18_CONFIG;
  /** The first two are from the last tenth of the plays, so the model never trained on them. */
  const TEXTS = ['that they saw the king', 'me, how goes the world', 'the phone has no signal'];
  /** The last one comes first, because the picture is read from the bottom up. */
  const STOPS = ['start', 'block 1', 'block 2', 'block 3', 'block 4'].map((name, row) => ({ name, row })).toReversed();
  /** Pixels for the words on both sides, and for one letter. What doesn't fit is cut off on the left. */
  const SIDES = 92;
  const ROOM = 21;

  let text = $state(TEXTS[0]);
  let weights = $state.raw<ModelParamData | null>(null);
  let failed = $state(false);
  let width = $state(690);

  onMount(async () => {
    try {
      weights = await trainedModel();
    } catch (e) {
      console.warn(e);
      failed = true;
    }
  });

  const ids = $derived(encode(text).slice(0, contextLen));
  const from = $derived(Math.max(0, ids.length - Math.floor((width - SIDES) / ROOM)));

  /** For every stop, the likeliest next letter after each letter of the text. */
  const guesses = $derived.by(() => {
    if (!weights || ids.length === 0) return [];
    const model = weights;
    return running(pieces(model, ids))
      .filter((_, additions) => additions % 2 === 0)
      .map((stream) => {
        const table = scores(model, stream);
        return ids.map((_, i) => {
          const chances = softmax(Array.from(table.subarray(i * vocabSize, (i + 1) * vocabSize)));
          const chance = Math.max(...chances);
          return { id: chances.indexOf(chance), chance };
        });
      });
  });
  const hits = $derived(guesses.map((row) => row.filter(({ id }, i) => i >= from && id === ids[i + 1]).length));
</script>

<div class="widget">
  <p class="try">Read the rows from the bottom up. Then type something of your own.</p>

  <div class="chips">
    {#each TEXTS as sample (sample)}
      <button type="button" aria-pressed={text === sample} onclick={() => (text = sample)}>{sample}</button>
    {/each}
  </div>
  <label class="type">Your text <input type="text" bind:value={text} maxlength={contextLen} autocomplete="off" autocapitalize="off" spellcheck="false" /></label>

  <div class="table" bind:clientWidth={width}>
    {#if guesses.length > 0}
      <table>
        <thead>
          <tr class="next">
            <th scope="row">answer</th>
            {#each ids.slice(from) as _, i (i)}<td>{from + i + 1 < ids.length ? nameOf(ids[from + i + 1]) : '?'}</td>{/each}
            <th scope="col">right</th>
          </tr>
        </thead>
        <tbody>
          {#each STOPS as { name, row } (row)}
            <tr>
              <th scope="row">{name}</th>
              {#each guesses[row].slice(from) as { id, chance }, i (i)}
                <td class={{ right: id === ids[from + i + 1] }} style:--chance={chance}>{nameOf(id)}</td>
              {/each}
              <td class="hits">{hits[row]}</td>
            </tr>
          {/each}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">it reads</th>
            {#each ids.slice(from) as id, i (i)}<td>{nameOf(id)}</td>{/each}
            <td></td>
          </tr>
        </tfoot>
      </table>
    {:else}
      <p class="note">{failed ? "The model didn't load. Check your connection and reload the page." : weights ? 'Type at least one letter.' : 'Opening the model.'}</p>
    {/if}
  </div>
  <p class="note"><span class="key">Teal</span> squares are right guesses. The stronger the color, the surer the model.</p>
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
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .note { font-size: 0.875rem; color: var(--site-fg-muted); }

  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  button {
    padding: 0.4rem 0.9rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    cursor: pointer;
  }
  button:hover { border-color: var(--river); }
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  .type { display: grid; gap: 0.3rem; font-weight: 600; }
  .type input {
    min-width: 0;
    min-height: 48px;
    padding: 0.5rem 0.75rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--input-bg);
    color: var(--site-fg);
    font: 400 1.125rem var(--font-mono);
  }

  .table { min-height: 15.5rem; }
  table { display: table; width: 100%; margin: 0; table-layout: fixed; border-collapse: separate; border-spacing: 2px; }
  th, td { padding: 0; border: 0; }
  td { height: 2rem; text-align: center; font-family: var(--font-mono); font-size: 1rem; }
  th { width: 3.4rem; text-align: left; font-size: 0.8125rem; font-weight: 400; }
  th[scope='col'] { width: 2.1rem; text-align: right; }
  tbody td { border-radius: var(--radius-sm); background: color-mix(in srgb, var(--site-fg) calc(4% + 14% * var(--chance)), transparent); }
  /* Never strong enough to swallow the letter on it, in either theme. */
  tbody .right { background: color-mix(in srgb, var(--ink-teal) calc(16% + 24% * var(--chance)), transparent); font-weight: 700; }
  tbody .hits { background: none; text-align: right; font-family: inherit; font-weight: 700; font-variant-numeric: tabular-nums; }
  .next td { color: var(--ink-teal-text); font-weight: 700; }
  tfoot td { font-weight: 700; }
  .key { padding: 0 0.35em; border-radius: var(--radius-sm); background: color-mix(in srgb, var(--ink-teal) 40%, transparent); color: var(--site-fg); }
</style>
