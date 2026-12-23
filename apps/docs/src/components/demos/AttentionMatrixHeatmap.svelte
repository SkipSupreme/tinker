<script lang="ts">
  /**
   * One real head at work: block 2, head 3 of the trained model, reading
   * "to be or". Rows ask and columns get asked.
   *   shares  who looks at whom, in percent
   *   mask    the scores behind it, and what happens without the mask
   */
  import { nameOf, encode } from '../../lib/m18/text';
  import { sharesOf } from './attention';
  import real from './attention-real.json';
  import { fmt } from './row-vectors';

  const { show = 'shares' }: { show?: 'shares' | 'mask' } = $props();

  const LETTERS = encode('to be or').map(nameOf);
  const NAMES = ['the t', 'the first o', 'the first space', 'the b', 'the e', 'the second space', 'the second o', 'the r'];

  // svelte-ignore state_referenced_locally
  let row = $state(show === 'mask' ? 3 : 4);
  let isMasked = $state(true);
  let isShares = $state(true);
  let width = $state(700);

  const shares = $derived(real.scores.map((scores, i) => sharesOf(scores, isMasked ? i : undefined)));
  const isHidden = (i: number, j: number): boolean => isMasked && j > i;

  const percent = (p: number): string => `${Math.round(100 * p)}%`;
  /** The two it looks at most, in words. */
  const says = $derived.by(() => {
    const [first, second] = shares[row].map((share, j) => ({ share, j })).sort((a, b) => b.share - a.share);
    const asker = NAMES[row].replace('the', 'The');
    const who = (j: number): string => (j === row ? 'itself' : NAMES[j]);
    const early = first.j > row ? ", which hasn't been written yet" : '';
    if (!isShares) return `${asker} scores highest with ${who(first.j)}, ${fmt(real.scores[row][first.j], 1)}${early}.`;
    if (first.share > 0.995) return `${asker} can only look at itself.`;
    return `${asker} gives ${percent(first.share)} to ${who(first.j)}${early || ` and ${percent(second.share)} to ${who(second.j)}`}.`;
  });

</script>

<div class="widget">
  <p class="try">
    {#if show === 'shares'}
      Pick a letter on the left. Who is it looking at?
    {:else}
      Take the mask off. What does the b look at now?
    {/if}
  </p>

  {#if show === 'mask'}
    <div class="row">
      <div role="group" aria-label="Mask">
        <button type="button" aria-pressed={isMasked} onclick={() => (isMasked = true)}>Mask on</button>
        <button type="button" aria-pressed={!isMasked} onclick={() => (isMasked = false)}>Mask off</button>
      </div>
      <div role="group" aria-label="Numbers in the table">
        <button type="button" aria-pressed={!isShares} onclick={() => (isShares = false)}>Scores</button>
        <button type="button" aria-pressed={isShares} onclick={() => (isShares = true)}>Shares</button>
      </div>
    </div>
  {/if}

  <div class="table" bind:clientWidth={width}>
    <table>
      <thead>
        <tr>
          <td></td>
          {#each LETTERS as letter, j (j)}<th scope="col" aria-label={NAMES[j]}>{letter}</th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each LETTERS as letter, i (i)}
          <!-- The button does this for a keyboard. -->
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
          <tr class={{ picked: i === row }} onclick={() => (row = i)}>
            <th scope="row"><button type="button" aria-label={NAMES[i]} aria-pressed={i === row}>{letter}</button></th>
            {#each shares[i] as share, j (j)}
              <td class={{ hidden: isHidden(i, j) }} style:--share={isHidden(i, j) ? 0 : share}>
                {#if isHidden(i, j)}
                  {#if show === 'mask'}{isShares ? 0 : '−∞'}{/if}
                {:else if isShares}
                  {Math.round(100 * share)}
                {:else}
                  {fmt(real.scores[i][j], width < 420 ? 0 : 1)}
                {/if}
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <p class="says" role="status">{says}</p>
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

  .row, .row > div { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .row { gap: 0.5rem 1.5rem; }
  .row button {
    padding: 0.4rem 0.9rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    cursor: pointer;
  }
  .row button:hover { border-color: var(--river); }
  .row button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  table { display: table; table-layout: fixed; width: 100%; margin: 0; border-collapse: separate; border-spacing: 2px; }
  th, td { height: 2.4rem; padding: 0; border: 0; text-align: center; font-size: clamp(0.75rem, 2.4vw, 1rem); font-weight: 400; font-variant-numeric: tabular-nums; }
  th { font-family: var(--font-mono); font-size: 1.0625rem; font-weight: 700; }
  thead > tr > * { height: 1.8rem; }
  tbody tr { cursor: pointer; }
  tbody td {
    border-radius: var(--radius-sm);
    /* Never dark enough to swallow the number on it. */
    background: color-mix(in srgb, var(--ink-sea) calc(55% * var(--share)), var(--demo-stage));
  }
  tbody td.hidden { background: none; color: var(--site-fg-muted); }
  th button {
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  th button:hover { background: var(--site-surface); }
  .picked button, .picked button:hover { background: var(--ink-orange-text); color: var(--on-ink); }
  .picked td { position: relative; font-weight: 700; }
  .picked td::after { content: ''; position: absolute; inset: 0 -1px; border-block: 2px solid var(--ink-orange); pointer-events: none; }
  .says { min-height: 1.5em; line-height: 1.5; }

  @media (max-width: 560px) {
    .says { min-height: 3em; }
  }
</style>
