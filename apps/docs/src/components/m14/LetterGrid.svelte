<script lang="ts">
  /**
   * Which letter follows which, as a picture. A row for the letter you're on, a
   * column for the one that comes next, and a box gets darker the likelier it is.
   * Press anywhere in a row to pick that row. Whoever uses this puts a slider next
   * to it that does the same, for a keyboard.
   */
  interface Props {
    /** The letters down the side and along the top. */
    down: readonly string[];
    along: readonly string[];
    /** From 0 for an empty box to 1. */
    shade: (row: number, column: number) => number;
    /** The row that is picked. */
    row: number;
    ink?: string;
    /** What to write in a box, where the boxes are big enough. */
    write?: (row: number, column: number) => string;
    label: string;
  }
  let { down, along, shade, row = $bindable(), ink = 'var(--ink-sea)', write, label }: Props = $props();

  /** With numbers on them, the boxes stay pale enough to read. */
  const darkest = $derived(write ? 45 : 100);
  const shades = $derived(down.map((_, i) => along.map((_, j) => darkest * shade(i, j))));

  function press(event: MouseEvent & { currentTarget: HTMLElement }): void {
    const { top, height } = event.currentTarget.getBoundingClientRect();
    // The letters along the top take up the first line.
    const at = Math.floor(((down.length + 1) * (event.clientY - top)) / height) - 1;
    if (at >= 0) row = Math.min(down.length - 1, at);
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<div class="grid" role="img" aria-label={label} style:--rows={down.length + 1} style:--columns={along.length + 1} style:--ink={ink} onclick={press}>
  <span class="picked" style:grid-row={row + 2}></span>
  {#each along as letter, j (letter)}<b class="top" style:grid-area="1 / {j + 2}">{letter}</b>{/each}
  {#each down as letter, i (letter)}
    <b class={{ on: i === row, low: letter === '␣' }} style:grid-area="{i + 2} / 1">{letter}</b>
    {#each along as next, j (next)}
      {#if shades[i][j] > 0}<i style:grid-area="{i + 2} / {j + 2}" style:--dark="{shades[i][j].toFixed(1)}%">{write?.(i, j)}</i>{/if}
    {/each}
  {/each}
</div>

<style>
  .grid {
    container-type: inline-size;
    display: grid;
    grid-template: repeat(var(--rows), minmax(0, 1fr)) / repeat(var(--columns), minmax(0, 1fr));
    aspect-ratio: var(--columns) / var(--rows);
    font-size: 0.75rem;
    line-height: 1;
    cursor: pointer;
  }
  .grid > * { display: grid; place-items: center; }
  b { font-family: var(--font-mono); font-weight: 400; }
  i {
    margin: 0.5px;
    border-radius: 2px;
    background: color-mix(in srgb, var(--ink) var(--dark), transparent);
    font-family: var(--font-mono);
    font-style: normal;
    font-size: 0;
  }
  /* Clear of the frame around the first row. */
  .top { transform: translateY(-0.2em); }
  /* The sign for a space sits below the line. This lifts it to the middle of its row. */
  .low { box-sizing: border-box; padding-bottom: 0.65em; line-height: 0; }
  .on { border-radius: 3px; background: var(--ink-orange-text); color: var(--on-ink); font-weight: 700; }
  .picked {
    grid-column: 1 / -1;
    border-radius: 3px;
    box-shadow: 0 0 0 1.5px var(--ink-orange);
    background: color-mix(in srgb, var(--ink-orange) 10%, transparent);
  }
  @container (min-width: 30rem) {
    b { font-size: 0.875rem; }
    i { font-size: 0.8125rem; }
  }
</style>
