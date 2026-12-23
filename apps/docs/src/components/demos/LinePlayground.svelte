<script lang="ts">
  /**
   * One chart, four things to do with a straight line.
   *   hunt       find points that make an equation true, and watch them line up
   *   slide      move two points along a fixed line: rise over run stays put
   *   equations  put two points anywhere and read their line three ways
   *   turn       a line, and the one at a right angle to it
   */
  import { clamp, Coordinates, Line, Mafs, MovablePoint, Point, Polygon, Tex, Text, type Constraint, type Vec2 } from 'svelte-mafs';
  import { untrack } from 'svelte';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { frac, gcd, plain, sum, term, tidy, wholeGrid } from './algebra';

  type Mode = 'hunt' | 'slide' | 'equations' | 'turn';
  const { mode = 'slide' }: { mode?: Mode } = $props();

  const view: { x: Vec2; y: Vec2 } = $derived(
    mode === 'hunt' || mode === 'slide' ? { x: [-5, 5], y: [-2.5, 4.5] } : { x: [-8, 8], y: [-5.6, 5.6] },
  );

  let stage: HTMLDivElement;
  /** 0 while the lesson step it sits in is hidden. */
  let stageWidth = $state(700);
  /** Chart units in one pixel, so a label keeps its distance on a phone too. */
  const px = $derived((view.x[1] - view.x[0]) / (stageWidth || 700));
  /** The spot `distance` pixels from a point, at a right angle to the line. Positive is the upper side. */
  function offLine([x, y]: Vec2, [across, up]: Vec2, distance: number): Vec2 {
    const reach = (distance * px * (Math.sign(across) || 1)) / Math.hypot(across, up);
    return [x - up * reach, y + across * reach];
  }

  // hunt and slide both use y = x/2 + 1.
  const height = (x: number) => x / 2 + 1;

  // --- hunt
  const GOAL = 4;
  let spot = $state<Vec2>([2, 3]);
  let found = $state<Vec2[]>([]);
  const passes = $derived(spot[1] === height(spot[0]));
  const lineShows = $derived(found.length >= GOAL);
  const onHalves: Constraint = ([x, y]) => [clamp(Math.round(x * 2) / 2, -4.5, 4.5), clamp(Math.round(y * 2) / 2, -2, 4)];

  $effect(() => {
    if (!passes) return;
    const here: Vec2 = [spot[0], spot[1]];
    untrack(() => {
      if (found.some(([x]) => x === here[0])) return;
      found.push(here);
      if (found.length === GOAL) celebrateCorrect(stage);
    });
  });

  // --- slide
  let a = $state(-3);
  let b = $state(3);
  const run = $derived(b - a);
  const rise = $derived(height(b) - height(a));
  /** The spot on the line nearest to where they dragged, in tenths. */
  const onLine = (low: number, high: number): Constraint => ([x, y]) => {
    const nearest = clamp(Math.round(8 * (x + (y - 1) / 2)) / 10, low, high);
    return [nearest, height(nearest)];
  };

  // --- equations and turn
  /** Whole numbers, and never on top of the other point. */
  const onGrid = (now: Vec2, other: Vec2, wide: number, high: number): Constraint => ([x, y]) => {
    const next: Vec2 = [clamp(Math.round(x), -wide, wide), clamp(Math.round(y), -high, high)];
    return next[0] === other[0] && next[1] === other[1] ? [now[0], now[1]] : next;
  };

  let p = $state<Vec2>([-4, -2]);
  let q = $state<Vec2>([4, 4]);
  const up = $derived(q[1] - p[1]);
  const across = $derived(q[0] - p[0]);
  const slope = $derived(across === 0 ? '' : frac(up, across));
  const crossing = $derived(p[1] - (up / across) * p[0]);
  const crossingTex = $derived(across === 0 ? '' : frac(p[1] * across - up * p[0], across));
  function startingFrom([x0, y0]: Vec2): string {
    const away = sum('x', tidy(-x0));
    return `${sum('y', tidy(-y0))} = ${slope === '1' || x0 === 0 ? term(slope, away) : term(slope, `(${away})`)}`;
  }
  /** Axis numbers are at every second grid line, just under the x axis and just left of the y axis. */
  const onNumber = (along: number, beside: number) =>
    beside < 0 && beside > -28 * px && Math.abs(along) > 1 && Math.abs(along - 2 * Math.round(along / 2)) < 13 * px;
  /** Above the line, or below it if that lands on an axis number or past the top. */
  function nameSpot(at: Vec2): Vec2 {
    const [x, y] = offLine(at, [across, up], 23);
    return onNumber(x, y) || onNumber(y, x) || y > view.y[1] - 10 * px ? offLine(at, [across, up], -23) : [x, y];
  }

  const HOME: Vec2 = [0, 0];
  let tip = $state<Vec2>([3, 2]);
  const turned = $derived<Vec2>([-tip[1], tip[0]]);
  const flat = $derived(tip[0] === 0 || tip[1] === 0);
  const corner = $derived.by((): Vec2[] => {
    const k = (14 * px) / Math.hypot(...tip);
    const [u, v]: Vec2[] = [[tip[0] * k, tip[1] * k], [turned[0] * k, turned[1] * k]];
    return [HOME, u, [u[0] + v[0], u[1] + v[1]], v];
  });
  /** For blue's slope, on the side of the line that its triangle is not on. Red's gets the same quarter turn as the line. */
  const slopeSpot = $derived(offLine(tip, tip, tip[1] > 0 ? 30 : -30));
  /** 2/3 on one line, for inside the chart, where a stacked fraction gets too small on a phone. */
  function flatFrac(top: number, bottom: number): string {
    const shared = gcd(top, bottom) * Math.sign(bottom);
    return bottom === shared ? String(top / shared) : `${top / shared}/${bottom / shared}`;
  }
  const upAcross = ([x, y]: Vec2) => `\\dfrac{\\text{up }{${tidy(y)}}}{\\text{across }{${tidy(x)}}} = ${frac(y, x)}`;
</script>

<div class="widget">
  <p class="try">
    {#if mode === 'hunt'}
      Drag the point until <Tex math={'y = \\tfrac{1}{2}x + 1'} /> comes out true. Find four spots where it does.
    {:else if mode === 'slide'}
      Slide A and B along the line. Which number refuses to change?
    {:else if mode === 'equations'}
      Drag A and B anywhere on the grid, and read the equations underneath.
    {:else}
      Drag the point on the blue line. The red line always stays at a right angle to it.
    {/if}
  </p>

  <div class="stage" bind:this={stage} bind:clientWidth={stageWidth}>
    <Mafs width={560} height={392} viewBox={view} label="Chart of a straight line">
      {#each wholeGrid(view) as line}
        <Line.Segment {...line} color="var(--mafs-grid-color)" weight={1} />
      {/each}

      {#if mode === 'hunt'}
        {#if lineShows}
          <Line.ThroughPoints point1={[0, 1]} point2={[2, 2]} color="var(--ink-sea)" weight={2.5} />
        {/if}
        <Coordinates.Cartesian grid={false} />
        {#each found as [x, y]}
          <Point {x} {y} color="var(--ink-sea)" />
        {/each}
        <MovablePoint bind:x={spot[0]} bind:y={spot[1]} color="var(--ink-orange)" step={0.5} constrain={onHalves} label="Point to test" />
      {:else if mode === 'slide'}
        <Line.ThroughPoints point1={[0, 1]} point2={[2, 2]} color="var(--ink-sea)" weight={2.5} />
        <Line.Segment point1={[a, height(a)]} point2={[b, height(a)]} color="var(--ink-teal)" weight={3} />
        <Line.Segment point1={[b, height(a)]} point2={[b, height(b)]} color="var(--ink-red)" weight={3} />
        <Text x={(a + b) / 2} y={height(a) - 15 * px} latex={tidy(run)} color="var(--ink-teal-text)" size={15} />
        <Text x={b + 24 * px} y={(height(a) + height(b)) / 2} latex={tidy(rise)} color="var(--ink-red-text)" size={15} />
        <Text x={offLine([a, height(a)], [2, 1], 24)[0]} y={offLine([a, height(a)], [2, 1], 24)[1]} latex="A" size={15} />
        <Text x={offLine([b, height(b)], [2, 1], 24)[0]} y={offLine([b, height(b)], [2, 1], 24)[1]} latex="B" size={15} />
        <!-- With a step of 0.13, the up arrow also gets as far as the next tenth along this line. -->
        <MovablePoint bind:x={a} y={height(a)} color="var(--ink-orange)" step={0.13} constrain={onLine(-4.4, b - 0.6)} label="Point A" />
        <MovablePoint bind:x={b} y={height(b)} color="var(--ink-orange)" step={0.13} constrain={onLine(a + 0.6, 3.8)} label="Point B" />
      {:else if mode === 'equations'}
        <Line.ThroughPoints point1={p} point2={q} color="var(--ink-sea)" weight={2.5} />
        <Coordinates.Cartesian grid={false} />
        {#if Math.abs(crossing) < 5 && p[0] !== 0 && q[0] !== 0}
          <Point x={0} y={crossing} color="var(--ink-teal)" />
          <Text x={14 * px} y={crossing - 14 * px * (up * across < 0 ? -1 : 1)} latex="b" color="var(--ink-teal-text)" size={15} />
        {/if}
        <Text x={nameSpot(p)[0]} y={nameSpot(p)[1]} latex="A" size={15} />
        <Text x={nameSpot(q)[0]} y={nameSpot(q)[1]} latex="B" size={15} />
        <MovablePoint bind:x={p[0]} bind:y={p[1]} color="var(--ink-sea)" step={1} constrain={onGrid(p, q, 6, 5)} label="Point A" />
        <MovablePoint bind:x={q[0]} bind:y={q[1]} color="var(--ink-sea)" step={1} constrain={onGrid(q, p, 6, 5)} label="Point B" />
      {:else}
        <Polygon points={[HOME, [tip[0], 0], tip]} color="var(--ink-sea)" weight={1.5} opacity={0.6} fillColor="var(--ink-sea)" fillOpacity={0.12} />
        <Polygon points={[HOME, [0, tip[0]], turned]} color="var(--ink-red)" weight={1.5} opacity={0.6} fillColor="var(--ink-red)" fillOpacity={0.12} />
        <Line.ThroughPoints point1={HOME} point2={tip} color="var(--ink-sea)" weight={2.5} />
        <Line.ThroughPoints point1={HOME} point2={turned} color="var(--ink-red)" weight={2.5} />
        <Polygon points={corner} color="var(--site-fg)" weight={1.25} opacity={0.6} />
        {#if !flat}
          <Text x={slopeSpot[0]} y={slopeSpot[1]} latex={flatFrac(tip[1], tip[0])} color="var(--ink-sea-text)" size={16} />
          <Text x={-slopeSpot[1]} y={slopeSpot[0]} latex={flatFrac(turned[1], turned[0])} color="var(--ink-red-text)" size={16} />
        {/if}
        <MovablePoint bind:x={tip[0]} bind:y={tip[1]} color="var(--ink-sea)" step={1} constrain={onGrid(tip, HOME, 4, 4)} label="Point on the blue line" />
      {/if}
    </Mafs>
  </div>

  {#if mode === 'hunt'}
    <div class="sides">
      <Tex math={`y = ${tidy(spot[1])}`} />
      <span class={['verdict', { passes }]}>{passes ? 'equals' : 'does not equal'}</span>
      <Tex math={`\\tfrac{1}{2}(${tidy(spot[0])}) + 1 = ${tidy(height(spot[0]))}`} />
    </div>
    <div class="foot">
      <p role="status">
        {#if lineShows}
          They line up. Every other point on this line passes too, and nothing off it does.
        {:else}
          {found.length || 'None'} found so far.
        {/if}
      </p>
      <button type="button" onclick={() => (found = [])} disabled={found.length === 0}>Start over</button>
    </div>
  {:else if mode === 'slide'}
    <div class="sides">
      <span class="key rise">rise {plain(rise)}</span>
      <span class="key run">run {plain(run)}</span>
      <Tex math={`\\dfrac{\\text{rise}}{\\text{run}} = \\dfrac{${tidy(rise)}}{${tidy(run)}} = ${tidy(rise / run)}`} />
    </div>
  {:else if mode === 'equations' && across === 0}
    <p class="note">
      This line is <Tex math={`x = ${tidy(p[0])}`} />. It goes straight up, so the run is 0. You can't divide by that, which means the line has no slope.
    </p>
  {:else if mode === 'equations'}
    <dl>
      <dt>from <Tex math="b" /></dt>
      <dd><Tex math={`y = ${sum(term(slope, 'x'), crossingTex)}`} /></dd>
      <dt>from <Tex math="A" /></dt>
      <dd><Tex math={startingFrom(p)} /></dd>
      <dt>from <Tex math="B" /></dt>
      <dd><Tex math={startingFrom(q)} /></dd>
    </dl>
  {:else if flat}
    <p class="note">One line is flat, so its slope is 0. The other goes straight up and has no slope, so there is nothing to compare.</p>
  {:else}
    <dl>
      <dt class="blue">blue slope</dt>
      <dd><Tex math={upAcross(tip)} /></dd>
      <dt class="red">red slope</dt>
      <dd><Tex math={upAcross(turned)} /></dd>
    </dl>
  {/if}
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
  .widget p {
    margin: 0;
  }
  .try {
    font-weight: 600;
  }
  .stage {
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
    overflow: hidden;
    user-select: none;
    -webkit-user-select: none;
  }
  .stage :global(svg) {
    display: block;
    width: 100%;
    height: auto;
  }

  .sides {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.9rem;
    min-height: 3rem;
    font-size: 1.1rem;
  }
  .verdict {
    font-size: 1rem;
    font-weight: 600;
    color: var(--ink-red-text);
  }
  .verdict.passes {
    color: var(--ink-teal-text);
  }
  .key {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    min-width: 5rem;
    font-size: 1rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .key::before {
    content: '';
    width: 14px;
    height: 4px;
    border-radius: 2px;
    background: currentColor;
  }
  .rise {
    color: var(--ink-red-text);
  }
  .run {
    color: var(--ink-teal-text);
  }

  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
  }
  .foot p {
    flex: 1 1 10rem;
  }
  button {
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: transparent;
    color: var(--site-fg);
    padding: 0.35rem 0.7rem;
    font-size: 0.95rem;
    cursor: pointer;
  }
  button:hover:not(:disabled) {
    border-color: var(--ink-orange);
  }
  button:disabled {
    opacity: 0.45;
    cursor: default;
  }

  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    align-items: center;
    gap: 0.35rem 1.25rem;
    min-height: 6.4rem;
    margin: 0;
  }
  dt {
    font-size: 0.95rem;
    color: var(--site-fg-muted);
  }
  .blue,
  .red {
    font-weight: 600;
  }
  .blue {
    color: var(--ink-sea-text);
  }
  .red {
    color: var(--ink-red-text);
  }
  dd {
    margin: 0;
    font-size: 1.1rem;
    white-space: nowrap;
  }
  .note {
    min-height: 6.4rem;
  }
</style>
