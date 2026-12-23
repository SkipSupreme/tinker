<script lang="ts">
  /**
   * (x + 3)² as a square cut into four tiles. Light up the two that x² + 9
   * counts, and you see the two it leaves out. The strips and the corner have
   * the colors they get again in CompleteTheSquare and ProductRuleRectangle.
   */
  import { Tex } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';

  /** In the order people write them. `counts` marks the ones that are in x² + 9, and `spot` is a place in the grid. */
  const TILES = [
    { math: 'x^2', says: 'x squared', ink: 'teal', spot: '2 / 2', counts: true, area: (x: number) => x * x },
    { math: '3x', says: '3x on top', ink: 'red', spot: '1 / 2', counts: false, area: (x: number) => 3 * x },
    { math: '3x', says: '3x on the right', ink: 'sea', spot: '2 / 3', counts: false, area: (x: number) => 3 * x },
    { math: '9', says: '9 in the corner', ink: 'sun', spot: '1 / 3', counts: true, area: () => 9 },
  ];

  let stage: HTMLDivElement;
  let x = $state(10);
  let lit = $state(TILES.map(() => false));
  const strays = $derived(TILES.some((tile, i) => lit[i] && !tile.counts));
  const isAll = $derived(lit.every(Boolean));
  const isFound = $derived(TILES.every((tile, i) => lit[i] === tile.counts));

  /** What the tiles that are on, or the ones that are off, add up to. */
  function addUp(on: boolean) {
    const tiles = TILES.filter((_, i) => lit[i] === on);
    return tiles.length ? `${tiles.map((t) => t.math).join(' + ')} = ${tiles.reduce((sum, t) => sum + t.area(x), 0)}` : '0';
  }

  let celebrated = false;
  function flip(i: number) {
    lit[i] = !lit[i];
    if (!isFound || celebrated) return;
    celebrated = true;
    celebrateCorrect(stage);
  }
</script>

<div class="widget">
  <p class="try">Light up the tiles that <Tex math="x^2 + 9" /> counts. What did it leave out?</p>

  <div class="body">
    <div class="stage" bind:this={stage}>
      <!-- The biggest square is 13 across, and that fills the frame. -->
      <div class="frame" style:--x={x} role="group" aria-label="Square with side x plus 3, cut into four tiles">
        {#each TILES as { math, says, ink, spot }, i}
          <button type="button" class={['tile', ink]} style:grid-area={spot} aria-label={says} aria-pressed={lit[i]} onclick={() => flip(i)}><Tex {math} /></button>
        {/each}
        {#each [['1 / 1', '3'], ['2 / 1', 'x'], ['3 / 2', 'x'], ['3 / 3', '3']] as [spot, side]}
          <span class="side" style:grid-area={spot} aria-hidden="true"><Tex math={side} /></span>
        {/each}
      </div>
    </div>

    <div class="numbers">
      <label>
        <Tex math={`x = ${x}`} />
        <input type="range" min="3" max="10" step="1" bind:value={x} aria-label="Value of x" />
      </label>
      <dl>
        <dt>whole</dt>
        <dd><Tex math={`(${x} + 3)^2 = ${(x + 3) ** 2}`} /></dd>
        <dt>lit</dt>
        <dd><Tex math={addUp(true)} /></dd>
        <dt>not lit</dt>
        <dd><Tex math={addUp(false)} /></dd>
      </dl>
      <p role="status">
        {#if isFound}
          That's all of <span class="one-piece"><Tex math="x^2 + 9" />.</span> It leaves out both strips, and they come to {6 * x}. Now change <span class="one-piece"><Tex math="x" />.</span>
        {:else if isAll}
          Now it's the whole square, strips and all.
        {:else if strays}
          <Tex math="x^2 + 9" /> has no <Tex math="3x" /> in it, so leave the strips out.
        {:else}
          {lit.some(Boolean) ? 'One more.' : 'Tap a tile to light it up.'}
        {/if}
      </p>
    </div>
  </div>
</div>

<style>
  .widget {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    background: var(--demo-card);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    padding: clamp(0.9rem, 2vw, 1.25rem);
    box-shadow: var(--shadow-card);
  }
  p {
    margin: 0;
  }
  .try {
    font-weight: 600;
    line-height: 1.5;
  }
  .body {
    display: grid;
    align-items: center;
    gap: 0.85rem 1.25rem;
  }
  @media (min-width: 720px) {
    .body {
      grid-template-columns: minmax(0, 1fr) 16.5rem;
    }
  }

  .stage {
    container-type: inline-size;
    padding: min(1rem, 4vw);
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
  }
  /* The biggest square is 13 across and fills it. Smaller ones sit in the bottom left corner, and the page holds still.
     What's in the tiles never gets too big for the smallest one. */
  .frame {
    --edge: 28px;
    --unit: calc((100cqw - var(--edge)) / 13);
    display: grid;
    grid-template-columns: var(--edge) calc(var(--x) * var(--unit)) calc(3 * var(--unit));
    grid-template-rows: calc(3 * var(--unit)) calc(var(--x) * var(--unit)) var(--edge);
    align-content: end;
    height: calc(13 * var(--unit) + var(--edge));
    font-size: min(1.05rem, 7.5cqw);
    line-height: 1.2;
  }
  .side {
    display: grid;
    place-items: center;
  }
  .tile {
    display: grid;
    place-items: center;
    min-width: 0;
    min-height: 0;
    margin: -0.75px;
    padding: 0;
    border: 1.5px dashed var(--input-border);
    background: transparent;
    color: var(--site-fg-muted);
    font-size: inherit;
    cursor: pointer;
  }
  .tile:hover {
    background: color-mix(in srgb, var(--ink) 14%, transparent);
  }
  .tile[aria-pressed='true'] {
    border-style: solid;
    background: color-mix(in srgb, var(--ink) 40%, transparent);
    color: var(--site-fg);
  }
  .red {
    --ink: var(--ink-red);
  }
  .sun {
    --ink: var(--ink-sun);
  }
  .teal {
    --ink: var(--ink-teal);
  }
  .sea {
    --ink: var(--ink-sea);
  }

  .numbers {
    container-type: inline-size;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }
  label {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    white-space: nowrap;
  }
  label input {
    flex: 1;
    min-width: 0;
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    align-items: baseline;
    gap: 0.35rem 1.25rem;
    margin: 0;
  }
  /* Only when someone has made their text a lot bigger. */
  @container (max-width: 13rem) {
    dl {
      grid-template-columns: 1fr;
    }
  }
  dt {
    font-size: 0.95rem;
    color: var(--site-fg-muted);
  }
  dd {
    margin: 0;
    font-size: 1.05rem;
  }
  /* Room for the longest message. */
  p[role='status'] {
    min-height: 5.3em;
  }
</style>
