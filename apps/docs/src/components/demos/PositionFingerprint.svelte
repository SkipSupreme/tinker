<script lang="ts">
  /**
   * Clock hands that turn as you count through the positions in a text.
   *   one   a single hand, 1 radian per position. Position 44 looks almost like position 0.
   *   four  three slower hands beside it, and the eight numbers they give every position
   */
  import { untrack } from 'svelte';
  import { Circle, Line, Mafs, Point } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { onCircle, TAU } from './angles';
  import { fmt } from './row-vectors';

  type Show = 'one' | 'four';
  const { show = 'four' }: { show?: Show } = $props();

  const LAST = 63;
  /** How many positions each hand needs for one radian. */
  const CLOCKS = $derived(show === 'one' ? [1] : [1, 10, 100, 1000]);
  let position = $state(untrack(() => (show === 'one' ? 1 : 44)));
  const hands = $derived(CLOCKS.map((slow) => ({ speed: slow === 1 ? '1 radian' : `1/${slow} radian`, tip: onCircle(position / slow) })));

  // --- one: which position looks like position 0?
  /** The angle between this hand and the one at position 0, the short way. */
  const gap = $derived(Math.abs(position - TAU * Math.round(position / TAU)));
  const found = $derived(position > 0 && gap < 0.05);
  let stage = $state<HTMLDivElement>();
  let celebrated = false;
  /** Runs when the slider is let go, so sliding past the answer doesn't count. */
  function settle() {
    if (show !== 'one' || !found || celebrated) return;
    celebrated = true;
    celebrateCorrect(stage!);
  }
  function move(by: number) {
    position += by;
    settle();
  }

  // --- four
  const positions = Array.from({ length: LAST + 1 }, (_, p) => p);
  const numbersOf = (p: number) => CLOCKS.flatMap((slow) => [Math.sin(p / slow), Math.cos(p / slow)]);
  /** -1 is no color at all and 1 is all of it. */
  const shade = (v: number, i: number) => `color-mix(in srgb, var(${i % 2 ? '--ink-sea' : '--ink-red'}) ${Math.round(50 * (v + 1))}%, transparent)`;
</script>

<div class="widget">
  <p class="try">
    {#if show === 'one'}
      Position 0 points straight to the right. Which other position points almost the same way?
    {:else}
      Go through the positions, one at a time and then fast. Which hands tell neighbors apart?
    {/if}
  </p>

  <div class="body {show}">
    <div class="dials" bind:this={stage}>
      {#each hands as { speed, tip: [cos, sin] } (speed)}
        <figure>
          <div class="stage">
            <Mafs width={200} height={200} viewBox={{ x: [-1.2, 1.2], y: [-1.2, 1.2] }} label="Hand that turns {speed} a step">
              <Circle center={[0, 0]} radius={1} color="var(--site-fg-muted)" weight={1.5} />
              <Line.Segment point1={[0, 0]} point2={[1, 0]} color="var(--site-fg-muted)" weight={2} />
              <Line.Segment point1={[0, 0]} point2={[cos, 0]} color="var(--ink-sea)" weight={5} />
              <Line.Segment point1={[cos, 0]} point2={[cos, sin]} color="var(--ink-red)" weight={5} />
              <Line.Segment point1={[0, 0]} point2={[cos, sin]} color="var(--ink-orange)" weight={3} />
              <Point x={cos} y={sin} color="var(--ink-orange)" />
            </Mafs>
          </div>
          <figcaption>
            {#if show === 'four'}<span>{speed} a step</span>{/if}
            <span class="pair"><span class="red">sin <b>{fmt(sin, 2)}</b></span> <span class="sea">cos <b>{fmt(cos, 2)}</b></span></span>
          </figcaption>
        </figure>
      {/each}
    </div>

    <div class="controls">
      <span class="count">position <strong>{position}</strong></span>
      <button type="button" aria-label="−1 position" disabled={position === 0} onclick={() => move(-1)}>−1</button>
      <input type="range" min="0" max={LAST} step="1" bind:value={position} onchange={settle} aria-label="Position in the text" />
      <button type="button" aria-label="+1 position" disabled={position === LAST} onclick={() => move(1)}>+1</button>
      {#if show === 'one'}
        <p role="status">
          {#if position === 0}
            This is position 0 itself.
          {:else if found}
            That's the one. The hand is off by {fmt(gap, 2)} radians, about 1 degree.
          {:else if gap < 0.2}
            Close, but off by {fmt(gap, 2)} radians. Another position comes much closer.
          {:else}
            Off by {fmt(gap, 2)} radians.
          {/if}
        </p>
      {/if}
    </div>

    {#if show === 'four'}
      <figure class="table">
        <div class="rows" role="img" aria-label="The eight numbers of all 64 positions">
          {#each positions as p (p)}
            <div class={['row', { now: p === position }]}>
              {#each numbersOf(p) as v, i (i)}<i style:background={shade(v, i)}></i>{/each}
            </div>
          {/each}
        </div>
        <figcaption>Full color is 1, no color is −1.</figcaption>
      </figure>
    {/if}
  </div>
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
  p, figure { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }

  .body { display: grid; gap: 0.9rem 1.75rem; }
  .four .dials { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; }
  figcaption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 0.6rem; margin-top: 0.35rem; font-variant-numeric: tabular-nums; }
  .four figcaption { font-size: 0.9rem; }
  .pair { display: flex; flex-wrap: wrap; gap: 0 0.6rem; white-space: nowrap; }
  b { font-weight: 600; }
  .red { color: var(--ink-red-text); }
  .sea { color: var(--ink-sea-text); }

  .table { display: grid; grid-template-rows: 1fr auto; }
  .rows { display: grid; grid-auto-rows: 1fr; min-height: 15rem; }
  .row { display: grid; grid-template-columns: repeat(8, 1fr); }
  .now { outline: 2px solid var(--site-fg); }

  .controls { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.75rem; font-variant-numeric: tabular-nums; }
  .count { flex: 1; }
  strong { font-size: 1.25rem; }
  .controls p { order: 2; flex: 1 0 100%; min-height: 3.2em; line-height: 1.6; }
  input { order: 1; flex: 1 0 100%; min-width: 0; }
  button {
    padding: 0.4rem 0.8rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  button:hover:enabled { border-color: var(--river); }
  button:disabled { opacity: 0.5; cursor: default; }

  @media (min-width: 640px) {
    .one { grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr); align-items: center; }
    .four { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); }
    .four .table { grid-area: 1 / 2; }
    .four .controls { grid-column: 1 / -1; }
    .four .count { flex: 0 0 7rem; }
    .four input { order: 0; flex: 1; }
  }
</style>
