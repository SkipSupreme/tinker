<script lang="ts">
  /**
   * What became of the += once everything is a table. A whole batch shares its
   * weights, so every row of it pays into the same gradients.
   *   weights  tap a box of dW and see the products it adds up, one from each row
   *   bias     two ways to add up dY, and the one batch size at which the wrong way fits
   */
  import { celebrateCorrect } from '../../lib/celebrate';
  import { plain } from './algebra';

  interface Props {
    show?: 'weights' | 'bias';
  }
  const { show = 'weights' }: Props = $props();

  let widget: HTMLDivElement;
  const inBrackets = (n: number) => (n < 0 ? `(${plain(n)})` : plain(n));
  const add = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

  // --- weights: a batch of 3 through a layer with 2 inputs and 2 outputs
  const X = [[2, 1], [-1, 3], [0, 2]];
  const DY = [[1, -2], [3, 0], [-1, 4]];
  /** The four boxes of dW. Box i, j belongs to the weight from input i to output j, and adds up one product for each row. */
  const BOXES = [[0, 0], [0, 1], [1, 0], [1, 1]].map(([i, j]) => {
    const pieces = X.map((x, row) => [x[i], DY[row][j]]);
    return { i, j, pieces, total: add(pieces.map(([x, dy]) => x * dy)) };
  });
  let found = $state(BOXES.map(() => false));
  let latest = $state<number | null>(null);
  const picked = $derived(latest === null ? null : BOXES[latest]);
  const full = $derived(found.every(Boolean));
  function open(box: number) {
    const wasFull = full;
    latest = box;
    found[box] = true;
    if (full && !wasFull) celebrateCorrect(widget);
  }
  function close() {
    found = BOXES.map(() => false);
    latest = null;
  }

  // --- bias: up to 6 examples, 4 outputs. With 4 examples, no box holds the same number both ways, so the wrong way shows.
  const ROWS = [[1, -2, 0, 3], [2, 1, -1, -3], [-1, 4, 2, 1], [3, 0, -1, -2], [1, -1, -2, 5], [-2, 1, 1, -4]];
  const WIDE = ROWS[0].length;
  let batch = $state(3);
  let axis = $state<0 | 1>(0);
  const rows = $derived(ROWS.slice(0, batch));
  const down = $derived(ROWS[0].map((_, column) => add(rows.map((row) => row[column]))));
  const across = $derived(rows.map(add));
  const trap = $derived(axis === 1 && batch === WIDE);
  let wasTrapped = false;
  function look() {
    if (trap && !wasTrapped) celebrateCorrect(widget);
    wasTrapped ||= trap;
  }
</script>

{#snippet table(name: string, numbers: number[][], says: string, lit: number | undefined, isRed = false)}
  <div class="table" role="img" aria-label="{name}: {numbers.map((row) => row.join(', ')).join('; ')}">
    <p><code>{name}</code>{says}</p>
    <div class="cells" style:--columns={numbers[0].length}>
      {#each numbers as row, r (r)}
        {#each row as n, c (c)}<span class={['cell', { red: isRed, lit: c === lit }]}>{plain(n)}</span>{/each}
      {/each}
    </div>
  </div>
{/snippet}

<div class="widget" bind:this={widget}>
  {#if show === 'weights'}
    <p class="try">Three examples went through the same <code>W</code>. Tap each box of <code>dW</code> to see who pays into it.</p>
    <div class="tables">
      {@render table('X', X, ' what went in', picked?.i)}
      {@render table('dY', DY, ' what came back', picked?.j, true)}
      <div class="table">
        <p><code>dW</code> your turn</p>
        <div class="cells" style:--columns="2">
          {#each BOXES as { i, j, total }, box (box)}
            <button type="button" class={['cell', 'red', { picked: latest === box }]} aria-label="dW, row {i + 1}, column {j + 1}" onclick={() => open(box)}>{found[box] ? plain(total) : ''}</button>
          {/each}
        </div>
      </div>
    </div>
    <div class="row">
      <div class="status" role="status">
        {#if picked}
          <p class="sum">{picked.pieces.map(([x, dy]) => `${inBrackets(x)} × ${inBrackets(dy)}`).join(' + ')} = <b class="red">{plain(picked.total)}</b></p>
          <p>{#if full}All four at once are <code>X.T @ dY</code>.{:else}One product from every row, and then they add up.{/if}</p>
        {:else}
          <p>Every weight was used three times, once for each row.</p>
        {/if}
      </div>
      <button type="button" class="button quiet" disabled={!picked} onclick={close}>Start over</button>
    </div>
  {:else}
    <p class="try"><code>db</code> needs 4 numbers, one for each bias. Adding along the rows is wrong. Find the batch size where it fits anyway.</p>
    <div class="controls">
      <div class="chips" role="group" aria-label="Which way to add up">
        <button type="button" class="chip" aria-pressed={axis === 0} onclick={() => ((axis = 0), look())}>Down each column</button>
        <button type="button" class="chip" aria-pressed={axis === 1} onclick={() => ((axis = 1), look())}>Along each row</button>
      </div>
      <label><span>examples in the batch: <b class="orange">{batch}</b></span><input type="range" min="2" max="6" bind:value={batch} oninput={look} /></label>
    </div>
    <div class="stage">
      <div class="cells five">
        {#each ROWS as row, r (r)}
          {#each row as n, c (c)}<span class={['cell', 'red', { gone: r >= batch }]}>{r < batch ? plain(n) : ''}</span>{/each}
          <span class={['cell', { sum: axis === 1 && r < batch, off: axis === 0 || r >= batch }]}>{axis === 1 && r < batch ? plain(across[r]) : ''}</span>
        {/each}
        {#each down as n, c (c)}<span class={['cell', 'last', { sum: axis === 0, off: axis === 1 }]}>{axis === 0 ? plain(n) : ''}</span>{/each}
      </div>
    </div>
    <div class="status tall" role="status">
      <p><code>dY.sum(axis={axis})</code> gives {axis === 0 ? WIDE : batch} numbers.</p>
      {#if axis === 0}
        <p>One for each bias, whatever the size of the batch.</p>
      {:else if trap}
        <p><b class="red">It fits, and nothing complains.</b> The right answer is [{down.map(plain).join(', ')}], so every one of these is wrong.</p>
      {:else}
        <p>One for each example. <code>b</code> has {WIDE}, so Python stops with an error, and you know.</p>
      {/if}
    </div>
  {/if}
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
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.6; }
  b.red { color: var(--ink-red-text); }
  .orange { color: var(--ink-orange-text); }
  .orange, p.sum { font-variant-numeric: tabular-nums; }

  .tables { display: flex; flex-wrap: wrap; justify-content: center; gap: 1rem clamp(1.25rem, 6vw, 3.5rem); padding: 1rem 0.5rem; border-radius: var(--radius-lg); background: var(--demo-stage); }
  .table { display: grid; align-content: start; gap: 0.5rem; font-size: 0.9375rem; color: var(--site-fg-muted); }
  .cells { display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 3rem)); gap: 4px; justify-content: center; }
  .cell {
    display: grid;
    place-items: center;
    min-height: 2.75rem;
    padding: 0;
    border: 1.5px solid var(--site-border);
    border-radius: var(--radius-md);
    background: var(--demo-card);
    color: var(--site-fg);
    font: 600 1rem var(--font-mono);
  }
  .cell.red { color: var(--ink-red-text); }
  .cell.lit { border-color: var(--ink-sun); background: color-mix(in srgb, var(--ink-sun) 28%, var(--demo-card)); }
  button.cell { border-color: var(--input-border); cursor: pointer; }
  button.cell:hover { border-color: var(--river); }
  button.cell.picked { border: 2.5px solid var(--river); }

  .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1.5rem; }
  .status { display: grid; gap: 0.2rem; align-content: center; flex: 1 1 18rem; min-height: 3.4rem; }
  .status.tall { min-height: 5.2rem; align-content: start; }

  .controls { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem 1.5rem; }
  .controls label { display: grid; flex: 1 1 14rem; max-width: 22rem; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .chip {
    min-height: 2.75rem;
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  .chip:hover { border-color: var(--river); }
  .chip[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  .stage { padding: 0.9rem 0.5rem; border-radius: var(--radius-lg); background: var(--demo-stage); }
  .five { --columns: 5; }
  .five .cell { min-height: 2.25rem; }
  .five .gone { border-style: dashed; background: none; }
  .five .last { margin-top: 0.5rem; }
  .five .off { border-color: transparent; background: none; }
  .five .sum { border: 2.5px solid var(--ink-red); color: var(--ink-red-text); }
</style>
