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
  /** As wide as it is on a phone, so nothing moves there when the real width comes in. */
  const USUAL_WIDTH = 310;
  /** 0 while the lesson step it sits in is hidden. */
  let stageWidth = $state(USUAL_WIDTH);
  /** Chart units in one pixel, so a label keeps its distance at any size. */
  const px = $derived((view.x[1] - view.x[0]) / (stageWidth || USUAL_WIDTH));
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

  function startOver() {
    found = [];
    spot = [2, 3];
  }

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
  const ratio = $derived(`rise ${tidy(rise)}, run ${tidy(run)}, rise over run ${tidy(rise / run)}`);

  // --- equations and turn
  /** Whole numbers, and never on top of the other point. */
  const onGrid = (now: Vec2, other: Vec2, wide: number, high: number): Constraint => ([x, y]) => {
    const next: Vec2 = [clamp(Math.round(x), -wide, wide), clamp(Math.round(y), -high, high)];
    return next[0] === other[0] && next[1] === other[1] ? [now[0], now[1]] : next;
  };

  let p = $state<Vec2>([-5, 2]);
  let q = $state<Vec2>([5, 4]);
  const up = $derived(q[1] - p[1]);
  const across = $derived(q[0] - p[0]);
  const slope = $derived(across === 0 ? '' : frac(up, across));
  const crossing = $derived(p[1] - (up / across) * p[0]);
  const crossingTex = $derived(across === 0 ? '' : frac(p[1] * across - up * p[0], across));
  function startingFrom([x0, y0]: Vec2): string {
    const away = sum('x', tidy(-x0));
    // The braces keep a narrow screen from breaking the line inside the brackets.
    return `${sum('y', tidy(-y0))} = ${slope === '1' || x0 === 0 ? term(slope, away) : term(slope, `{(${away})}`)}`;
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
  /** For blue's slope, on the side of the line that its triangle isn't on, and inside the chart. Red's gets the same quarter turn as the line. */
  const slopeSpot = $derived.by((): Vec2 => {
    const [x, y] = offLine(tip, tip, tip[1] > 0 ? 30 : -30);
    const edge = view.y[1] - 12 * px;
    return [x, clamp(y, -edge, edge)];
  });
  /** 2/3 on one line, for inside the chart, where a stacked fraction gets too small on a phone. */
  function flatFrac(top: number, bottom: number): string {
    const shared = gcd(top, bottom) * Math.sign(bottom);
    return bottom === shared ? String(top / shared) : `${top / shared}/${bottom / shared}`;
  }
  const upAcross = ([x, y]: Vec2) => `\\dfrac{\\text{up }{${tidy(y)}}}{\\text{across }{${tidy(x)}}} = ${frac(y, x)}`;

  /** What the equations say, for someone who listens. */
  const heard = $derived.by(() => {
    if (mode === 'turn') return flat ? '' : `Blue's slope is ${flatFrac(tip[1], tip[0])} and red's is ${flatFrac(turned[1], turned[0])}.`;
    if (across === 0) return '';
    return `The slope is ${flatFrac(up, across)}, and the line crosses the y axis at ${flatFrac(p[1] * across - up * p[0], across)}.`;
  });
</script>

<div class="widget">
  <p class="try">
    {#if mode === 'hunt'}
      Drag the point until <Tex math={'y = \\tfrac{1}{2}x + 1'} /> comes out true. Find four spots where it does.
    {:else if mode === 'slide'}
      Slide A and B along the line. Which number refuses to change?
    {:else if mode === 'equations'}
      Drag A and B anywhere. What do the three equations have in common?
    {:else}
      Drag the point on the blue line. The red line always stays at a right angle to it.
    {/if}
  </p>

  <div class="body">
    <div class="stage" bind:this={stage} bind:clientWidth={stageWidth}>
      <Mafs width={USUAL_WIDTH} height={217} viewBox={view} label="Chart of a straight line">
        {#each wholeGrid(view) as line}
          <Line.Segment {...line} color="var(--mafs-grid-color)" weight={1} />
        {/each}

        {#if mode === 'hunt'}
          {#if lineShows}
            <Line.ThroughPoints point1={[0, 1]} point2={[2, 2]} color="var(--ink-sea)" weight={2.5} />
          {/if}
          <Coordinates.Cartesian grid={false} yAxis={false} />
          <!-- This one is drawn by hand, without the 1 that the line goes straight through. KaTeX makes 11.6 as big as the 14 of the other axis. -->
          <Line.Segment point1={[0, view.y[0]]} point2={[0, view.y[1]]} color="var(--mafs-fg)" weight={1} />
          {#each [-2, 2, 4] as y}
            <Text x={(y < 0 ? -14 : -10) * px} {y} latex={String(y)} size={11.6} />
          {/each}
          {#each found as [x, y]}
            <Point {x} {y} color="var(--ink-sea)" />
          {/each}
          <MovablePoint bind:x={spot[0]} bind:y={spot[1]} color="var(--ink-orange)" step={0.5} constrain={onHalves} label="Point to test" />
        {:else if mode === 'slide'}
          <Line.ThroughPoints point1={[0, 1]} point2={[2, 2]} color="var(--ink-sea)" weight={2.5} />
          <Line.Segment point1={[a, height(a)]} point2={[b, height(a)]} color="var(--ink-teal)" weight={3} />
          <Line.Segment point1={[b, height(a)]} point2={[b, height(b)]} color="var(--ink-red)" weight={3} />
          <Text x={(a + b) / 2} y={height(a) - 15 * px} latex={tidy(run)} color="var(--ink-teal-text)" size={15} />
          <Text x={Math.min(b + 25 * px, view.x[1] - 14 * px)} y={(height(a) + height(b)) / 2} latex={tidy(rise)} color="var(--ink-red-text)" size={15} />
          <Text x={offLine([a, height(a)], [2, 1], 24)[0]} y={offLine([a, height(a)], [2, 1], 24)[1]} latex="A" size={15} />
          <Text x={offLine([b, height(b)], [2, 1], 24)[0]} y={offLine([b, height(b)], [2, 1], 24)[1]} latex="B" size={15} />
          <!-- With a step of 0.13, the up arrow also gets as far as the next tenth along this line. -->
          <MovablePoint bind:x={a} y={height(a)} color="var(--ink-orange)" step={0.13} constrain={onLine(-4.4, b - 1)} label="Point A" says={ratio} />
          <MovablePoint bind:x={b} y={height(b)} color="var(--ink-orange)" step={0.13} constrain={onLine(a + 1, 3.8)} label="Point B" says={ratio} />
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

    <div class="side">
      {#if mode === 'hunt'}
        <div class="sides">
          <span class="left"><Tex math={`y = ${tidy(spot[1])}`} /></span>
          <span class={['verdict', { passes }]}>{passes ? 'equals' : "doesn't equal"}</span>
          <span class="right"><Tex math={`\\tfrac{1}{2}(${tidy(spot[0])}) + 1 = ${tidy(height(spot[0]))}`} /></span>
        </div>
        <p class="count" role="status">
          <span class="sr-only">{plain(spot[1])} {passes ? 'equals' : "doesn't equal"} {plain(height(spot[0]))}.</span>
          {#if lineShows}
            All on one line. Every other point on it passes too, and nothing off it does.
          {:else}
            {found.length || 'None'} found so far.
          {/if}
        </p>
        <button type="button" class="button quiet" onclick={startOver} disabled={found.length === 0}>Start over</button>
      {:else if mode === 'slide'}
        <div class="sides">
          <span class="key rise">rise {plain(rise)}</span>
          <span class="key run">run {plain(run)}</span>
          <span class="right"><Tex math={`\\dfrac{\\text{rise}}{\\text{run}} = \\dfrac{${tidy(rise)}}{${tidy(run)}} = ${tidy(rise / run)}`} /></span>
        </div>
      {:else}
        <p class="sr-only" role="status">{heard}</p>
        {#if mode === 'equations' && across === 0}
          <p class="note">
            This line is <span class="one-piece"><Tex math={`x = ${tidy(p[0])}`} />.</span> It goes straight up, so the run is 0. You can't divide by that, which means the line has no slope.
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
          <p class="note">One line is flat, so its slope is 0. The other goes straight up and has no slope, so there's nothing to compare.</p>
        {:else}
          <dl>
            <dt class="blue">blue slope</dt>
            <dd><Tex math={upAcross(tip)} /></dd>
            <dt class="red">red slope</dt>
            <dd><Tex math={upAcross(turned)} /></dd>
          </dl>
        {/if}
      {/if}
    </div>
  </div>
</div>

<style>
  .widget {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    container-type: inline-size;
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
  .side {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.6rem;
  }

  /* What's on the left stays put when a minus sign or a decimal comes along, and what's on the right has a line to itself. */
  .sides {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.9rem;
    font-size: 1.1rem;
  }
  .left {
    min-width: 4.6rem;
  }
  .right {
    flex-basis: 100%;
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
  /* Room for the last message from the start. */
  .count {
    min-height: 5.1em;
  }
  @container (min-width: 18rem) and (max-width: 30rem) {
    .count {
      min-height: 3.4em;
    }
  }

  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    align-items: center;
    gap: 0.35rem 1.25rem;
    min-height: 7.2rem;
    margin: 0;
  }
  /* Only when someone has made their text a lot bigger. */
  @container (max-width: 15rem) {
    dl {
      grid-template-columns: 1fr;
    }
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
    font-size: min(1.1rem, 12cqw);
  }
  .note {
    min-height: 7.2rem;
  }
  @container (max-width: 17rem) {
    dl,
    .note {
      min-height: 9rem;
    }
  }
</style>
