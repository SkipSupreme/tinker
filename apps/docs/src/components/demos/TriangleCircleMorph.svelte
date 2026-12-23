<script lang="ts">
  /**
   * Right triangles, three ways.
   *   proof    four of them slide around in a square, which proves Pythagoras
   *   stretch  one in the unit circle and a bigger copy: the sides change, their ratios don't
   *   slope    stretch it until it is 1 across, and its height is the tangent
   */
  import { untrack } from 'svelte';
  import { Circle, clamp, Line, Mafs, MovablePoint, Plot, Point, Polygon, Tex, Text, type Constraint, type Vec2 } from 'svelte-mafs';
  import { catchOn, follow, onCircle, TAU } from './angles';
  import { fmt } from './row-vectors';

  type Show = 'proof' | 'stretch' | 'slope';
  const { show = 'stretch' }: { show?: Show } = $props();

  // --- proof. The big square is a + b wide, and that never changes.
  const WIDE = 7;
  let a = $state(3);
  const b = $derived(WIDE - a);
  let slid = $state(0);
  const shift = (points: Vec2[], by: Vec2) => points.map(([px, py]): Vec2 => [px + by[0], py + by[1]]);
  /** Two of them stay put. The other two take turns, one along the slope and one around the corner, so nothing ever overlaps. */
  const triangles = $derived.by(() => {
    const [third, across, down] = [2 * slid, 4 * slid - 2, 4 * slid - 3].map((v) => clamp(v, 0, 1));
    return [
      [[0, 0], [a, 0], [0, b]],
      [[WIDE, 0], [a, 0], [WIDE, a]],
      shift([[WIDE, WIDE], [b, WIDE], [WIDE, a]], [-b * third, -a * third]),
      shift([[0, WIDE], [b, WIDE], [0, b]], [a * across, -b * down]),
    ] as Vec2[][];
  });
  const alongFloor: Constraint = ([px]) => [clamp(Math.round(2 * px) / 2, 1.5, WIDE - 1.5), 0];

  // --- stretch and slope
  /** The slope picture starts further around, where the handle doesn't cover the teal mark. */
  let theta = $state(untrack(() => (show === 'slope' ? 0.7 : 0.4)));
  const [x, y] = $derived(onCircle(theta));

  let pull = $state(3);
  /** The longest that still fits in the chart at this angle. */
  const longest = $derived(Math.min(3.5, 3.5 / x, 2.45 / y));
  const r = $derived(Math.min(pull, longest));
  const turn: Constraint = (p) => {
    theta = follow(theta, p, 0.3, 1.2);
    return onCircle(theta);
  };
  const outward: Constraint = ([px, py]) => {
    pull = clamp(catchOn(px * x + py * y, [2, 3], 0.05), 1.6, longest);
    return [pull * x, pull * y];
  };

  const EIGHTHS = Array.from({ length: 9 }, (_, i) => (i * TAU) / 8);
  const around: Constraint = (p) => {
    theta = catchOn(follow(theta, p), EIGHTHS, 0.03);
    return onCircle(theta);
  };
  /** Straight up there is nothing to divide by. */
  const tan = $derived(Math.abs(x) < 1e-9 ? null : y / x);
  const EDGE = 1.6;
  const inView = $derived(tan !== null && Math.abs(tan) < EDGE);
  /** The line through the point, as far as the chart goes, or up to the teal line if it gets there. */
  const slopeLine = $derived.by((): [Vec2, Vec2] => {
    if (tan === null || !inView) return [[(-EDGE * x) / y, -EDGE], [(EDGE * x) / y, EDGE]];
    return [[-1.3, -1.3 * tan], [1, tan]];
  });
</script>

<div class="widget">
  <p class="try">
    {#if show === 'proof'}
      Slide the four triangles and watch the empty part. Then change their shape and do it again.
    {:else if show === 'stretch'}
      Pull the outer corner along its line. Which rows of the table stay the same?
    {:else}
      Move the point up toward the top. What does the teal mark do?
    {/if}
  </p>

  <div class="body {show}">
    <div class="stage">
      {#if show === 'proof'}
        <Mafs width={400} height={400} viewBox={{ x: [-0.75, 7.75], y: [-0.75, 7.75] }} label="Four copies of a right triangle inside a square">
          {#if slid === 0}
            <Polygon points={[[a, 0], [WIDE, a], [b, WIDE], [0, b]]} weight={0} fillColor="var(--ink-teal)" fillOpacity={0.2} />
            <Text x={WIDE / 2} y={WIDE / 2} latex="c^2" size={24} color="var(--ink-teal-text)" />
            <Text x={a / 2 + (0.45 * b) / Math.hypot(a, b)} y={b / 2 + (0.45 * a) / Math.hypot(a, b)} latex="c" size={18} />
          {:else if slid === 1}
            <Polygon points={[[0, b], [a, b], [a, WIDE], [0, WIDE]]} weight={0} fillColor="var(--ink-sea)" fillOpacity={0.2} />
            <Polygon points={[[a, a], [WIDE, a], [WIDE, WIDE], [a, WIDE]]} weight={0} fillColor="var(--ink-red)" fillOpacity={0.2} />
            <Text x={a / 2} y={b + a / 2} latex="a^2" size={24} color="var(--ink-sea-text)" />
            <Text x={a + b / 2} y={a + b / 2} latex="b^2" size={24} color="var(--ink-red-text)" />
            <Text x={a / 2} y={WIDE + 0.4} latex="a" size={18} />
            <Text x={a + b / 2} y={WIDE + 0.4} latex="b" size={18} />
          {/if}
          {#each triangles as corners, i (i)}
            <Polygon points={corners} color="var(--site-fg-muted)" weight={1.5} fillColor="var(--ink-sun)" fillOpacity={0.45} />
          {/each}
          <Polygon points={[[0, 0], [WIDE, 0], [WIDE, WIDE], [0, WIDE]]} color="var(--site-fg)" weight={2} />
          <Text x={a / 2} y={-0.42} latex="a" size={18} />
          <Text x={a + b / 2} y={-0.42} latex="b" size={18} />
          <MovablePoint bind:x={a} y={0} constrain={alongFloor} step={0.5} color="var(--ink-orange)" label="Where side a ends and side b begins" />
        </Mafs>
      {:else if show === 'stretch'}
        <Mafs width={420} height={330} viewBox={{ x: [-0.3, 3.8], y: [-0.45, 2.75] }} label="A small right triangle inside a big one, with the same angle">
          <Plot.Parametric xy={(t) => onCircle(t)} t={[-0.3, Math.PI / 2 + 0.2]} color="var(--site-fg-muted)" weight={1.5} />
          <Polygon points={[[0, 0], [r * x, 0], [r * x, r * y]]} weight={0} fillColor="var(--ink-sun)" fillOpacity={0.2} />
          <Polygon points={[[0, 0], [x, 0], [x, y]]} weight={0} fillColor="var(--ink-sun)" fillOpacity={0.35} />
          <Line.Segment point1={[0, 0]} point2={[r * x, r * y]} color="var(--site-fg)" weight={2} />
          <Line.Segment point1={[0, 0]} point2={[r * x, 0]} color="var(--ink-sea)" weight={5} />
          <Line.Segment point1={[x, 0]} point2={[x, y]} color="var(--ink-red)" weight={5} />
          <Line.Segment point1={[r * x, 0]} point2={[r * x, r * y]} color="var(--ink-red)" weight={5} />
          <Point {x} y={0} color="var(--ink-sea)" />
          <MovablePoint {x} {y} constrain={turn} color="var(--ink-orange)" label="Corner on the unit circle, sets the angle" />
          <MovablePoint x={r * x} y={r * y} constrain={outward} color="var(--ink-orange)" label="Outer corner, sets the size" />
        </Mafs>
      {:else}
        <Mafs width={400} height={376} viewBox={{ x: [-1.4, 2], y: [-EDGE, EDGE] }} label="A line through the middle of the unit circle, and where it crosses the line that touches the circle at the right">
          <Line.Segment point1={[-1.3, 0]} point2={[1.3, 0]} color="var(--mafs-line-color)" weight={1} />
          <Line.Segment point1={[0, -EDGE]} point2={[0, EDGE]} color="var(--mafs-line-color)" weight={1} />
          <Circle center={[0, 0]} radius={1} color="var(--site-fg-muted)" weight={1.5} />
          <Line.Segment point1={[1, -EDGE]} point2={[1, EDGE]} color="var(--ink-teal)" weight={1.5} />
          <Line.Segment point1={slopeLine[0]} point2={slopeLine[1]} color="var(--ink-orange)" weight={2} />
          <Line.Segment point1={[0, 0]} point2={[x, 0]} color="var(--ink-sea)" weight={5} />
          <Line.Segment point1={[x, 0]} point2={[x, y]} color="var(--ink-red)" weight={5} />
          {#if tan !== null}
            <Line.Segment point1={[1, 0]} point2={[1, clamp(tan, -EDGE, EDGE)]} color="var(--ink-teal)" weight={6} />
          {/if}
          {#if inView && tan !== null}
            <Point x={1} y={tan} color="var(--ink-teal)" />
            <Text x={1.5} y={clamp(tan, -1.4, 1.4)} latex="\tan\theta" size={18} color="var(--ink-teal-text)" />
          {/if}
          <MovablePoint {x} {y} constrain={around} color="var(--ink-orange)" label="Point on the unit circle" />
        </Mafs>
      {/if}
    </div>

    <div class="side">
      {#if show === 'proof'}
        <input type="range" min="0" max="1" step="0.01" bind:value={slid} aria-label="Slide the triangles" />
        <p class="status" role="status">
          {#if slid === 0}
            The empty part is a tilted square with <Tex math="c" /> on every side.
          {:else if slid === 1}
            Now it's two squares, one with side <Tex math="a" /> and one with side <Tex math="b" />.
          {:else}
            The triangles don't change and never overlap. So the empty part changes its shape, but not its size.
          {/if}
        </p>
      {:else if show === 'stretch'}
        <table>
          <thead>
            <tr><td></td><th scope="col">small</th><th scope="col">big</th></tr>
          </thead>
          <tbody>
            <tr class="red"><th scope="row">up</th><td>{fmt(y, 2)}</td><td>{fmt(r * y, 2)}</td></tr>
            <tr class="sea"><th scope="row">across</th><td>{fmt(x, 2)}</td><td>{fmt(r * x, 2)}</td></tr>
            <tr><th scope="row">long side</th><td>1.00</td><td>{fmt(r, 2)}</td></tr>
            <tr class="red ratio"><th scope="row">up ÷ long side</th><td>{fmt(y, 2)}</td><td>{fmt(y, 2)}</td></tr>
            <tr class="sea"><th scope="row">across ÷ long side</th><td>{fmt(x, 2)}</td><td>{fmt(x, 2)}</td></tr>
          </tbody>
        </table>
      {:else}
        <dl>
          <dt class="red">up</dt><dd>{fmt(y, 3)}</dd>
          <dt class="sea">across</dt><dd>{fmt(x, 3)}</dd>
          <dt class="teal">up ÷ across</dt><dd>{tan === null ? 'none' : fmt(tan, 2)}</dd>
        </dl>
        <p class="status" role="status">
          {#if tan === null}
            The line goes straight up and never meets the teal one. There's nothing across to divide by.
          {:else if !inView}
            The line meets the teal one off the chart, at a height of {fmt(tan, 2)}.
          {:else}
            One step across, the line is at a height of {fmt(tan, 2)}.
          {/if}
        </p>
      {/if}
    </div>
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
  p, dl, dd { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .body { display: grid; gap: 0.9rem 1.75rem; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }

  input { width: 100%; }
  .status { min-height: 4.8em; margin-top: 0.75rem; line-height: 1.6; font-variant-numeric: tabular-nums; }

  .red { color: var(--ink-red-text); }
  .sea { color: var(--ink-sea-text); }
  .teal { color: var(--ink-teal-text); }

  .body table { display: table; width: 100%; margin: 0; border-collapse: collapse; table-layout: fixed; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .body :is(th, td) { width: 4rem; padding: 0.35rem 0; border: 0; font-weight: 400; text-align: right; }
  .body th[scope='row'] { width: auto; text-align: left; white-space: normal; }
  thead th { color: var(--site-fg-muted); }
  .body td { font-weight: 600; }
  .body .ratio :is(th, td) { border-top: 1.5px solid var(--site-fg-muted); }

  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    align-items: baseline;
    gap: 0.45rem 1.25rem;
  }
  dt { white-space: nowrap; }
  dd { font-size: 1.25rem; font-weight: 600; font-variant-numeric: tabular-nums; }

  @media (min-width: 640px) {
    .body { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); align-items: center; }
  }
</style>
