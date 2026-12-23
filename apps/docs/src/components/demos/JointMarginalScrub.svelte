<script lang="ts">
  import { untrack } from 'svelte';
  import { fmt } from './row-vectors';

  interface Props {
    /**
     * sums         press a letter to add up its row or its column
     * slices       press a letter to lift its line out and share it out again
     * independent  the same, next to a table where the two letters ignore each other
     */
    show?: 'sums' | 'slices' | 'independent';
  }
  let { show = 'sums' }: Props = $props();

  // Every pair made of these five letters in the plays the capstone trains on,
  // capitals included. There are 128,334, scaled down here to 1,000.
  const LETTERS = ['h', 'e', 'a', 'r', 't'];
  const COUNTED = [
    [0, 150, 83, 4, 11],
    [1, 32, 49, 97, 29],
    [1, 0, 0, 65, 67],
    [0, 80, 22, 7, 19],
    [203, 39, 17, 17, 7],
  ];
  const PAIRS = 1000;
  const MOST = Math.max(...COUNTED.flat());

  const add = (counts: number[]) => counts.reduce((a, b) => a + b, 0);
  const sums = {
    first: COUNTED.map(add),
    next: LETTERS.map((_, column) => add(COUNTED.map((row) => row[column]))),
  };

  type Side = keyof typeof sums;
  /** The row or column that was pressed last. */
  let side = $state<Side>('first');
  let at = $state(untrack(() => (show === 'sums' ? -1 : 4)));
  /** Sums that have been worked out, like `first4`. */
  let known = $state<string[]>([]);
  function press(newSide: Side, letter: number) {
    [side, at] = [newSide, letter];
    if (!known.includes(newSide + letter)) known.push(newSide + letter);
  }

  let ignoring = $state(false);
  const table = $derived(ignoring ? sums.first.map((first) => sums.next.map((next) => (first * next) / PAIRS)) : COUNTED);
  const line = $derived(at === -1 ? [] : side === 'first' ? table[at] : table.map((row) => row[at]));
  const sum = $derived(sums[side][at]);
</script>

{#snippet head(headSide: Side, letter: number)}
  <button type="button" aria-pressed={side === headSide && at === letter} aria-label="{headSide} letter {LETTERS[letter]}" onclick={() => press(headSide, letter)}>{LETTERS[letter]}</button>
{/snippet}

{#snippet margin(marginSide: Side, letter: number)}
  <td class="margin">{show !== 'sums' || known.includes(marginSide + letter) ? sums[marginSide][letter] : '?'}</td>
{/snippet}

<div class="widget">
  <p class="try">
    {#if show === 'sums'}
      Press a letter down the side to add up its row. Press one along the top to add up its column.
    {:else if show === 'slices'}
      Press letters down the side and along the top. How sure can one letter make you of the other?
    {:else}
      Press "as if independent", then try every letter down the side. What stays the same?
    {/if}
  </p>

  {#if show === 'independent'}
    <div class="chips">
      <button type="button" aria-pressed={!ignoring} onclick={() => (ignoring = false)}>as counted</button>
      <button type="button" aria-pressed={ignoring} onclick={() => (ignoring = true)}>as if independent</button>
    </div>
  {/if}

  <table>
    <caption>Out of 1,000 pairs. First letter down the side, next letter along the top.</caption>
    <thead>
      <tr>
        <td></td>
        {#each LETTERS as letter, column (letter)}<th scope="col">{@render head('next', column)}</th>{/each}
        <td></td>
      </tr>
    </thead>
    <tbody>
      {#each table as row, r (r)}
        <tr>
          <th scope="row">{@render head('first', r)}</th>
          {#each row as count, c (c)}
            <td class={['cell', { on: at === (side === 'first' ? r : c) }]} style:--heat="{Math.min(1, count / MOST) * 55}%">
              <span>{LETTERS[r]}{LETTERS[c]}</span>{ignoring ? count.toFixed(1) : count}
            </td>
          {/each}
          {@render margin('first', r)}
        </tr>
      {/each}
      <tr>
        <td></td>
        {#each LETTERS as letter, column (letter)}{@render margin('next', column)}{/each}
        <td class="margin">{PAIRS.toLocaleString('en-US')}</td>
      </tr>
    </tbody>
  </table>

  {#if show === 'sums'}
    <p role="status">
      {#if at === -1}
        Every pair is in here once, so all 25 numbers add up to 1,000.
      {:else}
        {side === 'first' ? 'Pairs that start with' : 'Pairs that end with'} <b>{LETTERS[at]}</b>:
        <span class="working">{line.join(' + ')} = <strong>{sum}</strong></span>
      {/if}
    </p>
  {:else}
    <div class="slice" role="status">
      <p>{#if side === 'first'}After <b>{LETTERS[at]}</b>, the next letter is{:else}Before <b>{LETTERS[at]}</b>, the first letter was{/if}</p>
      {#each line as count, i (i)}
        <b>{LETTERS[i]}</b>
        <span class="track"><i style:width="{(100 * count) / sum}%"></i></span>
        <span class="working">{ignoring ? '' : `${count} ÷ ${sum} = `}<b>{fmt(count / sum, 3)}</b></span>
      {/each}
    </div>
  {/if}
</div>

<style>
  .widget {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.9rem;
    padding: clamp(0.9rem, 2.5vw, 1.4rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
    font-variant-numeric: tabular-nums;
  }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }

  /* The lessons style every table, for tables of words. */
  .widget table { display: table; width: 100%; max-width: 34rem; margin: 0; justify-self: center; table-layout: fixed; border-collapse: separate; border-spacing: 2px; }
  .widget :is(th, td) { padding: 0; border: 0; text-align: center; }
  caption { padding-bottom: 0.5rem; font-size: 0.875rem; line-height: 1.4; text-align: left; color: var(--site-fg-muted); }
  button {
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  button:hover { border-color: var(--river); }
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }
  th button { width: 100%; height: 2.75rem; font-family: var(--font-mono); font-size: 1.05rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .chips button { padding: 0.4rem 1rem; border-radius: var(--radius-pill); }

  .widget .cell {
    height: 2.75rem;
    border: 2px solid transparent;
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, var(--ink-sea) var(--heat), var(--demo-stage)) border-box;
    line-height: 1.15;
  }
  .cell span { display: block; font-family: var(--font-mono); font-size: 0.75rem; }
  .widget .cell.on { border-color: var(--site-fg); }
  /* On a phone, 1,000 has to fit a column made for three digits. */
  .margin { font-size: clamp(0.875rem, 3.8vw, 1rem); font-weight: 600; }

  .working { font-variant-numeric: tabular-nums; font-size: 0.9375rem; white-space: nowrap; }
  strong { font-size: 1.25rem; }
  .slice { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 0.35rem 0.75rem; }
  .slice p { grid-column: 1 / -1; }
  .slice .working { text-align: right; }
  .track { height: 0.9rem; border-radius: var(--radius-sm); background: var(--demo-stage); }
  .track i { display: block; height: 100%; border-radius: inherit; background: var(--ink-sea); }
</style>
