<script lang="ts">
  /**
   * What a function does near a point, which is all a limit ever looks at.
   *   hole   zoom in on a point where there is no value, and read both sides
   *   value  put f(2) wherever you like and see what changes nearby (nothing)
   *   jump   the two sides never agree
   *   wild   one grows without end, one never stops swinging
   */
  import { untrack } from 'svelte';
  import { Coordinates, inferLabels, Line, Mafs, MovablePoint, Plot, Point, Polygon, Tex, Text, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { speak } from '../../lib/speak';

  type Mode = 'hole' | 'value' | 'jump' | 'wild';
  const { mode = 'hole' }: { mode?: Mode } = $props();

  type Name = 'hole' | 'jump' | 'blowup' | 'swing';
  interface Fn {
    math: string;
    f: (x: number) => number;
    /** The one x that has no value. */
    at: number;
    /** What you get if you try it anyway. */
    exactly: string;
  }
  const FNS: Record<Name, Fn> = {
    hole: { math: '\\frac{x^2 - 4}{x - 2}', f: (x) => (x * x - 4) / (x - 2), at: 2, exactly: '\\frac{0}{0}' },
    jump: { math: '\\frac{\\lvert x \\rvert}{x}', f: (x) => Math.abs(x) / x, at: 0, exactly: '\\frac{0}{0}' },
    blowup: { math: '\\frac{1}{x^2}', f: (x) => 1 / (x * x), at: 0, exactly: '\\frac{1}{0}' },
    swing: { math: '\\sin\\frac{1}{x}', f: (x) => Math.sin(1 / x), at: 0, exactly: '\\sin\\frac{1}{0}' },
  };

  let picked = $state<Name>(untrack(() => (mode === 'jump' ? 'jump' : mode === 'wild' ? 'blowup' : 'hole')));
  const fn = $derived(FNS[picked]);

  // --- zooming in. Each whole number of `zoom` is 10 times closer. It stops long
  // before the numbers get too close together for a computer to tell apart.
  const most = $derived(mode === 'wild' ? 3 : 4);
  let zoom = $state(0);
  /** Half the width of the chart. */
  const half = $derived(2 / 10 ** zoom);

  interface Row {
    /** Digits after the point: 0 for a distance of 1, 1 for 0.1, and so on. */
    digits: number;
    left: number;
    right: number;
  }
  /** One row for each power of ten. A row shows up once there is room for its dots. */
  const rows = $derived.by((): Row[] => {
    const seen = mode === 'value' ? [1, 2, 3] : [0, 1, 2, 3, 4].filter((digits) => 10 ** -digits > 0.15 * half);
    return seen.map((digits) => ({ digits, left: fn.at - 10 ** -digits, right: fn.at + 10 ** -digits }));
  });
  /** Rows still to come. They hold the table's height. */
  const blanks = $derived(mode === 'value' ? 0 : most + 1 - rows.length);

  // --- the value at the point, which is the learner's to choose
  const HEADING = 4;
  let value = $state(2.5);
  const filled = $derived(value === HEADING);
  const onLine = ([, y]: Vec2): Vec2 => {
    const next = Math.round(Math.min(6, Math.max(1.8, y)) * 10) / 10;
    // The pull of 4 is weaker than one press of an arrow key, so a key can leave it.
    return [2, Math.abs(next - HEADING) < 0.15 ? HEADING : next];
  };
  let stage = $state<HTMLDivElement>();
  let marked = false;
  function drop(y: number) {
    value = y;
    if (y !== HEADING || marked || !stage) return;
    marked = true;
    celebrateCorrect(stage);
  }

  // --- the chart you zoom. It always runs from -1 to 1 and the function is scaled to fit, because
  // Safari draws nothing at all when one side of a picture is thousands of times the other.
  const W = 440;
  const H = 340;
  /** The height in the middle, how much height one unit stands for, and how far the chart reaches. */
  const tall = $derived.by((): { middle: number; unit: number; reach: Vec2 } => {
    if (picked === 'hole') return { middle: HEADING, unit: half, reach: [-H / W, H / W] };
    // Ten times closer is a hundred times higher, so the picture keeps its shape.
    if (picked === 'blowup') return { middle: 0, unit: 1 / half ** 2, reach: [-2.4, 24] };
    return { middle: 0, unit: 1, reach: [-1.7, 1.7] };
  });
  const across = (x: number) => (x - fn.at) / half;
  const up = (y: number) => (y - tall.middle) / tall.unit;
  const curve = $derived((u: number) => up(fn.f(fn.at + u * half)));

  /** The numbers for x go under the chart, where the curve can't run through them. */
  const xs = $derived(inferLabels(fn.at - half, fn.at + half));
  /** The numbers for y go wherever this curve leaves room. */
  const ys = $derived.by((): { y: number; at: Vec2; math: string }[] => {
    if (picked === 'jump') return [{ y: 1, at: [-0.98, 1], math: '\\rlap{1}' }, { y: -1, at: [0.98, -1], math: '\\llap{-1}' }];
    if (picked === 'swing') return [1, -1].map((y) => ({ y, at: [-0.98, 1.2 * y], math: `\\rlap{${y}}` }));
    const [low, high] = picked === 'hole' ? [-0.6, 0.7] : [3.5, 22];
    const all = inferLabels(tall.middle + tall.reach[0] * tall.unit, tall.middle + tall.reach[1] * tall.unit);
    return all.filter((y) => up(y) > low && up(y) < high).map((y) => {
      const digits = y.toLocaleString('en-US', { maximumFractionDigits: 6 }).replaceAll(',', '{,}');
      return { y, at: [-0.98, up(y)], math: `\\rlap{${digits}}` };
    });
  });
  /** Closer to 0 than this, the waves of sin(1/x) are thinner than 3 pixels and a solid block takes over. */
  const stop = $derived(picked === 'swing' ? Math.min(1, Math.sqrt(3 / (Math.PI * W * half))) : 0);

  // --- numbers
  const minus = (text: string) => text.replace('-', '−');
  const atRow = (x: number, digits: number) => minus(x.toFixed(digits));
  function out(x: number, digits: number): string {
    const y = fn.f(x);
    if (picked === 'hole') return y.toFixed(digits);
    if (picked === 'swing') return minus(y.toFixed(3));
    return minus(Math.round(y).toLocaleString('en-US'));
  }
  const times = $derived(Number((10 ** zoom).toPrecision(2)).toLocaleString('en-US'));
</script>

{#snippet line(from: Vec2, to: Vec2, color = 'var(--mafs-fg)')}
  <Line.Segment point1={from} point2={to} {color} weight={1} />
{/snippet}

{#snippet dot(x: number, color: string)}
  <Point x={across(x)} y={up(fn.f(x))} {color} svg={{ stroke: 'var(--demo-stage)', 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }} />
{/snippet}

{#snippet open(x: number, y: number)}
  <Point {x} {y} color="var(--demo-stage)" svg={{ stroke: 'var(--ink-sea)', 'stroke-width': 2.5, 'vector-effect': 'non-scaling-stroke' }} />
{/snippet}

<div class="widget">
  <p class="try">
    {#if mode === 'hole'}
      Zoom in on <Tex math="x = 2" />. Which number are both sides closing in on?
    {:else if mode === 'value'}
      The dot is <Tex math="f(2)" />. Drag it up and down. Which rows of the table change?
    {:else if mode === 'jump'}
      Zoom in on 0. Do the two sides ever agree?
    {:else}
      Zoom in on 0. Does either of these settle on a number?
    {/if}
  </p>

  {#if mode === 'wild'}
    <div class="picker" role="group" aria-label="Function">
      {#each ['blowup', 'swing'] as const as name (name)}
        <button type="button" aria-pressed={picked === name} aria-label={speak(FNS[name].math)} onclick={() => { picked = name; zoom = 0; }}><Tex math={FNS[name].math} /></button>
      {/each}
    </div>
  {/if}

  <div class="body">
    <div class="picture">
      <div class="stage" bind:this={stage}>
        <Mafs width={W} height={H} viewBox={mode === 'value' ? { x: [-1.3, 5.3], y: [1.45, 6.55] } : { x: [-1, 1], y: tall.reach }} preserveAspectRatio={false} label="The function near x = {fn.at}">
          {#if mode === 'value'}
            <Coordinates.Cartesian xAxis={false} yAxis={false} />
            <Plot.OfX y={(x) => x + 2} color="var(--ink-sea)" weight={2.5} />
            <!-- After the curve, so the halo around each number keeps it readable. -->
            <Coordinates.Cartesian grid={false} />
            {#if !filled}{@render open(2, HEADING)}{/if}
            <MovablePoint x={2} bind:y={() => value, drop} constrain={onLine} step={0.2} color="var(--ink-orange)" label="f(2)" />
          {:else}
            {#each xs as x (x)}{@render line([across(x), tall.reach[0]], [across(x), tall.reach[1]], 'var(--mafs-grid-color)')}{/each}
            {#each ys as { y } (y)}{@render line([-1, up(y)], [1, up(y)], 'var(--mafs-grid-color)')}{/each}
            {#if picked !== 'hole'}
              {@render line([-1, 0], [1, 0])}
              {@render line([0, tall.reach[0]], [0, tall.reach[1]])}
            {/if}

            {#if picked === 'swing'}
              <Polygon
                points={[[-stop, -1], [stop, -1], [stop, 1], [-stop, 1]]}
                color="var(--ink-sea)"
                weight={2}
                fillColor="var(--ink-sea)"
                fillOpacity={1}
              />
            {/if}
            {#if stop < 1}
              {#each [[-1, -stop], [stop, 1]] as Vec2[] as side, i (i)}
                <Plot.OfX y={curve} domain={side} minSamplingDepth={picked === 'swing' ? 9 : 4} color="var(--ink-sea)" weight={2.5} />
              {/each}
            {/if}
            {#if picked === 'hole'}{@render open(0, 0)}{/if}
            {#if picked === 'jump'}
              {@render open(0, -1)}
              {@render open(0, 1)}
            {/if}
            {#each rows as { digits, left, right } (digits)}
              {@render dot(left, 'var(--ink-teal)')}
              {@render dot(right, 'var(--ink-red)')}
            {/each}
            {#each ys as { y, at, math } (y)}<Text x={at[0]} y={at[1]} latex={math} size={14} />{/each}
          {/if}
        </Mafs>
      </div>
      {#if mode !== 'value'}
        <div class="ticks" aria-hidden="true">
          {#each xs as x (x)}
            {#if Math.abs(across(x)) < 0.9}<span style:left="{50 + 50 * across(x)}%">{minus(String(x))}</span>{/if}
          {/each}
        </div>
        <label>
          <span>zoom ×{times}</span>
          <input type="range" min="0" max={most} step="0.05" bind:value={zoom} aria-label="Zoom" aria-valuetext="{times} times" />
        </label>
      {/if}
    </div>

    <table>
      <thead>
        <tr><th colspan="2" class="teal">from the left</th><th colspan="2" class="red">from the right</th></tr>
        <tr>
          {#each [0, 1] as side (side)}<th><Tex math="x" /></th><th><Tex math="f(x)" /></th>{/each}
        </tr>
      </thead>
      <tbody>
        {#each rows as { digits, left, right } (digits)}
          <tr>
            <td>{atRow(left, digits)}</td><td class="teal">{out(left, digits)}</td>
            <td>{atRow(right, digits)}</td><td class="red">{out(right, digits)}</td>
          </tr>
        {/each}
        {#each { length: blanks }}<tr class="blank" aria-hidden="true"><td colspan="4">&nbsp;</td></tr>{/each}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="2">exactly at {fn.at}</td>
          <td colspan="2">
            {#if mode === 'value'}<strong>{value}</strong>{:else}<Tex math={fn.exactly} />, no value{/if}
          </td>
        </tr>
      </tfoot>
    </table>
  </div>

  {#if mode === 'value'}
    <p class="note" role="status">
      {#if filled}
        Now the dot is where its neighbors were heading all along.
      {:else}
        The neighbors are heading for 4. They haven't noticed the dot.
      {/if}
    </p>
  {/if}
</div>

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
  .try, .note { font-weight: 600; }

  .picker { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  button {
    min-width: 5.5rem;
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-size: 1.1rem;
    cursor: pointer;
  }
  button:hover { border-color: var(--river); }
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  .body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem 1.5rem; }
  .picture { display: grid; gap: 0.5rem; align-content: start; }
  .stage {
    overflow: hidden;
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
    user-select: none;
    -webkit-user-select: none;
  }
  .stage :global(svg) { width: 100%; height: auto; }
  .ticks { position: relative; height: 1.4rem; margin-top: -0.25rem; font-size: 0.875rem; color: var(--site-fg-muted); }
  .ticks span { position: absolute; transform: translateX(-50%); }
  label { display: flex; align-items: center; gap: 1rem; }
  label span { min-width: 6.5rem; }
  input { flex: 1; }

  table { display: table; width: 100%; margin: 0; border-collapse: collapse; }
  th, td { padding: 0.2rem 0.3rem; border: 0; text-align: right; font-weight: 400; }
  /* A wider gap between the two halves than inside them. */
  th:nth-child(3), td:nth-child(3) { padding-left: 1rem; }
  thead tr:first-child th { text-align: center; font-weight: 600; }
  thead tr:last-child th { color: var(--site-fg-muted); }
  tbody tr { border-top: 1px solid var(--site-border); }
  .blank { border-color: transparent; }
  tbody td:nth-child(even) { font-weight: 700; }
  tfoot td { padding-top: 0.6rem; border-top: 2px solid var(--site-border); }
  tfoot td:first-child { text-align: left; }
  tfoot strong { font-size: 1.25rem; color: var(--ink-orange-text); }
  .teal { color: var(--ink-teal-text); }
  .red { color: var(--ink-red-text); }

  @media (min-width: 700px) {
    .body { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); }
    table { align-self: center; }
  }
  @media (max-width: 699px) {
    th, td { padding-inline: 0.1rem; }
    th:nth-child(3), td:nth-child(3) { padding-left: 0.6rem; }
    .note { min-height: 3em; }
  }
</style>
