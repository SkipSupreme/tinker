<script lang="ts">
  /**
   * What it means to add up a list that never ends.
   *   halves  1 + 1/2 + 1/4 + ... as pieces of a rectangle with an area of 2
   *   ratio   1 + r + r² + ... for any r: each step is a term, each dot is the total so far
   */
  import { Coordinates, Line, Mafs, Point, Polygon, Tex, Text, type Vec2 } from 'svelte-mafs';

  const { mode = 'ratio' }: { mode?: 'halves' | 'ratio' } = $props();

  // --- halves
  const MOST = 12;
  let count = $state(2);

  interface Piece {
    corners: Vec2[];
    middle: Vec2;
    /** The shorter side, to tell whether a label fits. */
    room: number;
  }
  /** Each piece takes half of what the ones before it left over. */
  const PIECES: Piece[] = [];
  {
    let [x, y, wide, tall] = [0, 0, 2, 1];
    for (let i = 0; i < MOST; i++) {
      const across = wide >= tall;
      const [w, h] = across ? [wide / 2, tall] : [wide, tall / 2];
      PIECES.push({ corners: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], middle: [x + w / 2, y + h / 2], room: Math.min(w, h) });
      if (across) [x, wide] = [x + w, wide - w];
      else [y, tall] = [y + h, tall - h];
    }
  }
  const sizeOf = (i: number) => (i === 0 ? '1' : `\\tfrac{1}{${2 ** i}}`);
  const halves = $derived.by(() => {
    const all = Array.from({ length: count }, (_, i) => sizeOf(i));
    return count > 5 ? [...all.slice(0, 4), '\\cdots', all[count - 1]] : all;
  });
  /** What is still empty is always as big as the last piece. */
  const empty = $derived(2 ** (1 - count));

  // --- ratio
  const TERMS = 20;
  let r = $state(0.5);
  const totals = $derived.by(() => {
    const out: number[] = [];
    let total = 0;
    for (let n = 0; n < TERMS; n++) out.push((total += r ** n));
    return out;
  });
  const settles = $derived(Math.abs(r) < 1);
  const limit = $derived(1 / (1 - r));
  /** Up a step or down one at each term, then across to the next. */
  const steps = $derived(totals.map((total, i) => ({ n: i + 1, from: totals[i - 1] ?? 0, to: total })));

  /** Leaves room on the left for the numbers of the y axis, on a phone too. */
  const across: Vec2 = [-3, TERMS + 0.8];
  const percent = (n: number) => (100 * (n - across[0])) / (across[1] - across[0]);
  const heights = $derived.by((): Vec2 => {
    const lowest = Math.min(0, ...totals);
    const highest = Math.max(1, ...totals, settles ? limit : 0);
    const margin = 0.12 * (highest - lowest);
    return [lowest - margin, highest + margin];
  });

  const show = (n: number, digits = 3) => String(Number(n.toFixed(digits))).replace('-', '−');
  const verdict = $derived.by(() => {
    if (settles) return `The totals settle on ${Math.abs(limit - Number(limit.toFixed(3))) < 1e-9 ? '' : 'about '}${show(limit)}.`;
    if (r === 1) return 'The totals go up by 1 every time, past any number you pick.';
    if (r > 1) return 'The totals grow faster and faster, past any number you pick.';
    if (r === -1) return 'The totals flip between 1 and 0 forever.';
    return 'The totals swing back and forth, wider every time.';
  });
</script>

{#if mode === 'halves'}
  <div class="widget">
    <p class="try">Keep adding pieces, each half as big as the last. Does the rectangle ever fill up?</p>
    <div class="stage">
      <Mafs width={600} height={312} viewBox={{ x: [-0.04, 2.04], y: [-0.04, 1.04] }} label="A rectangle with an area of 2, filled piece by piece">
        <Polygon points={[[0, 0], [2, 0], [2, 1], [0, 1]]} color="var(--site-fg-muted)" weight={2} />
        {#each PIECES.slice(0, count) as { corners, middle, room }, i (i)}
          <Polygon
            points={corners}
            color="var(--demo-stage)"
            weight={1.5}
            fillColor={i === count - 1 ? 'var(--ink-orange-text)' : 'var(--ink-sea-text)'}
            fillOpacity={1}
          />
          {#if room >= 0.24}<Text x={middle[0]} y={middle[1]} latex={sizeOf(i)} size={room > 0.4 ? 26 : 18} color="var(--on-ink)" />{/if}
        {/each}
      </Mafs>
    </div>
    <label>
      <span>{count} piece{count === 1 ? '' : 's'}</span>
      <input type="range" min="1" max={MOST} step="1" bind:value={count} aria-label="Number of pieces" />
    </label>
    <p class="sum"><Tex math={halves.join(' + ')} /></p>
    <dl aria-live="polite">
      <div><dt>filled so far</dt><dd>{show(2 - empty, 5)}</dd></div>
      <div><dt>still empty</dt><dd class="gap">{show(empty, 5)}</dd></div>
    </dl>
  </div>
{:else}
  <div class="widget">
    <p class="try">Change <Tex math="r" />. Which values make the totals settle down, and where do they settle for 0.5, 0.8 and 0.9?</p>
    <label>
      <span><Tex math={`r = ${r}`} /></span>
      <input type="range" min="-1.2" max="1.2" step="0.1" bind:value={() => r, (next) => (r = Math.round(next * 10) / 10)} aria-label="Ratio r" />
    </label>
    <ul>
      <li><i class="riser"></i>one term</li>
      <li><i class="dot"></i>the total so far</li>
      <li class={{ gone: !settles }}><i class="line"></i>where they settle</li>
    </ul>
    <div class="stage chart">
      <Mafs width={700} height={330} viewBox={{ x: across, y: heights }} preserveAspectRatio={false} label="The running total after each term">
        <Coordinates.Cartesian xAxis={false} yAxis={false} />
        {#if settles}
          <Line.Segment point1={[0, limit]} point2={[TERMS + 0.8, limit]} color="var(--ink-teal)" weight={2.5} svg={{ 'stroke-dasharray': '7 5' }} />
        {/if}
        {#each steps as { n, from, to } (n)}
          <Line.Segment point1={[n - 1, from]} point2={[n, from]} color="var(--site-fg-muted)" weight={1} />
          <Line.Segment point1={[n, from]} point2={[n, to]} color="var(--ink-sea)" weight={4} />
        {/each}
        <Line.Segment point1={[across[0], 0]} point2={[across[1], 0]} color="var(--mafs-fg)" weight={1} />
        <Coordinates.Cartesian grid={false} xAxis={false} />
        {#each steps as { n, to } (n)}
          <Point x={n} y={to} color="var(--ink-red)" />
        {/each}
      </Mafs>
    </div>
    <!-- Under the chart, where no step can cross them. -->
    <div class="ticks" aria-hidden="true">
      {#each [5, 10, 15, 20] as n (n)}<span style:left="{percent(n)}%">{n}</span>{/each}
      <p>number of terms</p>
    </div>
    <p class="verdict" role="status">{verdict}</p>
  </div>
{/if}

<style>
  .widget {
    display: grid;
    gap: 0.9rem;
    padding: clamp(0.9rem, 3vw, 1.25rem);
    background: var(--demo-card);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    box-shadow: var(--shadow-card);
    font-size: 1rem;
    line-height: 1.5;
    font-variant-numeric: tabular-nums;
  }
  p { margin: 0; }
  .try, .verdict { font-weight: 600; }

  .stage {
    overflow: hidden;
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
    user-select: none;
    -webkit-user-select: none;
  }
  .stage :global(svg) { width: 100%; height: auto; }

  label { display: flex; align-items: center; gap: 1rem; }
  label span { min-width: 5rem; }
  input { flex: 1; }

  .sum { font-size: 1.15rem; }
  dl { display: flex; flex-wrap: wrap; gap: 0.5rem 2.5rem; margin: 0; }
  dt { font-size: 0.9375rem; color: var(--site-fg-muted); }
  dd { margin: 0; min-width: 7rem; font-size: 1.5rem; font-weight: 700; line-height: 1.25; color: var(--ink-sea-text); }
  .gap { color: var(--site-fg); }

  ul { display: flex; flex-wrap: wrap; gap: 0.25rem 1.5rem; margin: 0; padding: 0; list-style: none; }
  li { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
  i { flex: none; }
  .gone { visibility: hidden; }
  .riser { width: 4px; height: 1.1rem; background: var(--ink-sea); }
  .dot { width: 0.75rem; height: 0.75rem; border-radius: 50%; background: var(--ink-red); }
  .line { width: 1.5rem; border-top: 3px dashed var(--ink-teal); }
  .ticks { position: relative; margin-top: -0.6rem; padding-top: 1.35rem; font-size: 0.875rem; color: var(--site-fg-muted); text-align: center; }
  .ticks span { position: absolute; top: 0; transform: translateX(-50%); }

  /* The chart draws to whatever size it is given, so a phone gets a taller one. */
  @media (max-width: 640px) {
    .chart :global(svg) { height: 230px; }
    .verdict { min-height: 3em; }
  }
</style>
