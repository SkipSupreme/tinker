<script lang="ts">
  /**
   * The rows of the small letters in a trained model's embedding table, as a map. Pick a
   * letter to see its 64 numbers and the three letters whose rows are most like it.
   */
  import Letter from '../m14/Letter.svelte';
  import { MAP, VECTORS } from '../m14/letter-vectors';
  import { unpack } from '../m14/weights';

  const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
  const VOWELS = 'aeiou';
  const rows = unpack(VECTORS);
  const biggest = Math.max(...rows.flat().map(Math.abs));

  /** The cosine from module 7. It is 1 for the same direction and 0 for a right angle. */
  const alike = (u: number[], v: number[]): number => u.reduce((sum, x, i) => sum + x * v[i], 0) / (Math.hypot(...u) * Math.hypot(...v));

  let picked = $state(4);
  const nearest = $derived(
    rows
      .map((row, i) => ({ i, cosine: alike(row, rows[picked]) }))
      .filter(({ i }) => i !== picked)
      .sort((a, b) => b.cosine - a.cosine)
      .slice(0, 3),
  );

  let width = $state(690);
  /** The map is 1.44 wide and 1.13 high, and a letter needs room around it. */
  const EDGE = 20;
  const scale = $derived(Math.min(360, (width - 2 * EDGE) / 1.44));
  const left = $derived((width - 1.44 * scale) / 2);
  const height = $derived(1.13 * scale + 2 * EDGE);
  const spots = $derived.by(() => {
    const at = MAP.map(([x, y]) => ({ x: left + (x + 0.605) * scale, y: EDGE + (0.558 - y) * scale }));
    // Letters that would cover each other step aside, half the way each.
    for (let round = 0; round < 60; round++) {
      for (const [i, a] of at.entries()) {
        for (const b of at.slice(i + 1)) {
          const apart = Math.hypot(b.x - a.x, b.y - a.y) || 0.01;
          const push = (24 - apart) / 2 / apart;
          if (push <= 0) continue;
          const [dx, dy] = [push * (b.x - a.x), push * (b.y - a.y)];
          a.x -= dx;
          a.y -= dy;
          b.x += dx;
          b.y += dy;
        }
      }
    }
    return at;
  });

  /** From one letter to another, stopping short of both. */
  function between(from: { x: number; y: number }, to: { x: number; y: number }) {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const gap = Math.min(0.45, 11 / Math.hypot(dx, dy));
    return { x1: from.x + gap * dx, y1: from.y + gap * dy, x2: to.x - gap * dx, y2: to.y - gap * dy };
  }

  function press(event: MouseEvent & { currentTarget: Element }): void {
    const { left, top } = event.currentTarget.getBoundingClientRect();
    const far = spots.map(({ x, y }) => Math.hypot(x - event.clientX + left, y - event.clientY + top));
    picked = far.indexOf(Math.min(...far));
  }
</script>

<div class="widget">
  <p class="try">Press a letter to see which three the model finds most like it. The vowels are blue. And what do the neighbors of <b>b</b> have in common?</p>

  <!-- The slider does the same for a keyboard. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <div class="stage" bind:clientWidth={width}>
    <svg {width} {height} role="img" aria-label="A map of the letters. Letters with similar rows are close together, and the vowels share a corner." onclick={press}>
      {#each nearest as { i, cosine } (i)}
        <line {...between(spots[picked], spots[i])} stroke-width={10 * cosine} />
      {/each}
      <circle cx={spots[picked].x} cy={spots[picked].y} r="14" />
      {#each spots as { x, y }, i (i)}
        <text {x} {y} class={{ vowel: VOWELS.includes(LETTERS[i]), on: i === picked }}>{LETTERS[i]}</text>
      {/each}
    </svg>
  </div>
  <input type="range" min="0" max="25" bind:value={picked} aria-label="Which letter to pick" aria-valuetext={LETTERS[picked]} />

  <p role="status">
    The rows most like <Letter is={LETTERS[picked]} /> belong to {#each nearest as { i }, n (i)}{n === 0 ? '' : n === 1 ? ', ' : ' and '}<Letter is={LETTERS[i]} />{/each}. This is the row itself, 64 numbers, blue above 0 and red below.
  </p>
  <div class="row" aria-hidden="true">
    {#each rows[picked] as value, j (j)}<i class={{ below: value < 0 }} style:--much="{Math.round((100 * Math.abs(value)) / biggest)}%"></i>{/each}
  </div>
  <p class="note">A flat map can't hold 64 numbers. It has room for 26% of the differences between these letters, so two that look close may not be. The lines go by all 64.</p>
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
  b { font-family: var(--font-mono); }
  .stage { overflow: hidden; border-radius: var(--radius-lg); background: var(--demo-stage); }
  svg { display: block; cursor: pointer; }
  text { fill: var(--site-fg); font: 1.125rem var(--font-mono); text-anchor: middle; dominant-baseline: central; }
  .vowel { fill: var(--ink-sea-text); font-weight: 700; }
  .on { fill: var(--on-ink); font-weight: 700; }
  circle { fill: var(--ink-orange-text); }
  line { stroke: var(--ink-orange); stroke-linecap: round; opacity: 0.6; }
  .row { display: grid; grid-template-columns: repeat(32, 1fr); gap: 1px; }
  .row i { aspect-ratio: 1; border-radius: 2px; background: color-mix(in srgb, var(--ink-sea) var(--much), transparent); }
  .row .below { background: color-mix(in srgb, var(--ink-red) var(--much), transparent); }
  .note { font-size: 0.875rem; color: var(--site-fg-muted); }
</style>
