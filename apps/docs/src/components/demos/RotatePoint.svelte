<script lang="ts">
  /**
   * Turns a point around the middle. The path to it, so far across and so far up,
   * turns in one piece, and the end of the path is the new address.
   */
  import { Circle, Line, Mafs, MovablePoint, Plot, Point, type Constraint, type Vec2 } from 'svelte-mafs';
  import { plain } from './algebra';
  import { catchOn, follow, onCircle, roundSum, TAU } from './angles';
  import { apply, fmt, rotation, tenths } from './row-vectors';

  const EDGE = 2.75;
  /** As far out as the point can go and still be in the chart after any turn. */
  const REACH = 2.4;
  const QUARTERS = [0, 1, 2, 3, 4].map((n) => (n * TAU) / 4);

  let point = $state<Vec2>([2, 1]);
  let theta = $state(1);
  const [x, y] = $derived(point);

  /** Where one step across and one step up end up. */
  const [blueStep, redStep] = $derived(rotation(theta));
  const bend = $derived(apply([x, 0], [blueStep, redStep]));
  const landed = $derived(apply(point, [blueStep, redStep]));
  const newX = $derived(roundSum(x * blueStep[0], y * redStep[0]));
  const newY = $derived(roundSum(x * blueStep[1], y * redStep[1]));

  const inReach: Constraint = (p) => {
    const shrink = Math.min(1, REACH / Math.hypot(...p));
    point = [tenths(shrink * p[0]), tenths(shrink * p[1])];
    return point;
  };
  const turn: Constraint = (p) => {
    theta = catchOn(follow(theta, p), QUARTERS, 0.04);
    return onCircle(theta);
  };
  /** The point's own trip around the middle. */
  const trip = $derived.by(() => {
    const [size, from] = [Math.hypot(x, y), Math.atan2(y, x)];
    return (t: number) => onCircle(from + t, size);
  });
</script>

<div class="widget">
  <p class="try">Turn the path with the point on the small circle. Try a quarter turn, then a half turn, and compare the two addresses.</p>

  <div class="body">
    <div class="stage">
      <Mafs width={400} height={400} viewBox={{ x: [-EDGE, EDGE], y: [-EDGE, EDGE] }} label="A path of blue and red steps, before and after a turn">
        <Line.Segment point1={[-EDGE, 0]} point2={[EDGE, 0]} color="var(--mafs-line-color)" weight={1} />
        <Line.Segment point1={[0, -EDGE]} point2={[0, EDGE]} color="var(--mafs-line-color)" weight={1} />
        <Circle center={[0, 0]} radius={1} color="var(--site-fg-muted)" weight={1.5} />
        <Plot.Parametric xy={(t) => onCircle(t)} t={[0, theta]} color="var(--ink-orange)" weight={4} />
        <Plot.Parametric xy={trip} t={[0, theta]} color="var(--site-fg-muted)" weight={1.5} style="dashed" />

        <Line.Segment point1={[0, 0]} point2={[x, 0]} color="var(--ink-sea)" weight={2} />
        <Line.Segment point1={[x, 0]} point2={[x, y]} color="var(--ink-red)" weight={2} />
        <Line.Segment point1={[0, 0]} point2={bend} color="var(--ink-sea)" weight={5} />
        <Line.Segment point1={bend} point2={landed} color="var(--ink-red)" weight={5} />
        <Point x={landed[0]} y={landed[1]} color="var(--ink-teal)" />

        <MovablePoint {x} {y} constrain={inReach} color="var(--ink-orange)" label="The point before the turn" />
        <MovablePoint x={blueStep[0]} y={blueStep[1]} constrain={turn} color="var(--ink-orange)" label="Point on the small circle, sets the turn" />
      </Mafs>
    </div>

    <table>
      <thead>
        <tr><td class="orange">turned by {fmt(theta, 2)}</td><th scope="col">across</th><th scope="col">up</th></tr>
      </thead>
      <tbody>
        <tr class="orange"><th scope="row">before</th><td>{plain(x)}</td><td>{plain(y)}</td></tr>
        <tr class="sea"><th scope="row">{plain(x)} × ({fmt(blueStep[0], 2)}, {fmt(blueStep[1], 2)})</th><td>{fmt(newX[0], 2)}</td><td>{fmt(newY[0], 2)}</td></tr>
        <tr class="red"><th scope="row">{plain(y)} × ({fmt(redStep[0], 2)}, {fmt(redStep[1], 2)})</th><td>{fmt(newX[1], 2)}</td><td>{fmt(newY[1], 2)}</td></tr>
        <tr class="teal total"><th scope="row">after</th><td>{fmt(newX[2], 2)}</td><td>{fmt(newY[2], 2)}</td></tr>
      </tbody>
    </table>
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
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .body { display: grid; gap: 0.9rem 1.75rem; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }

  /* Fixed columns, so that nothing moves when a minus sign comes or goes. */
  .body table { display: table; width: 100%; margin: 0; border-collapse: collapse; table-layout: fixed; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .body :is(th, td) { width: 4rem; padding: 0.4rem 0; border: 0; font-weight: 400; text-align: right; }
  .body :is(th[scope='row'], thead td) { width: auto; text-align: left; }
  thead th { color: var(--site-fg-muted); }
  .body tbody td { font-weight: 600; }
  .body .total :is(th, td) { border-top: 1.5px solid var(--site-fg-muted); }
  .orange { color: var(--ink-orange-text); }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }
  .teal { color: var(--ink-teal-text); }

  @media (min-width: 640px) {
    .body { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); align-items: center; }
  }
</style>
