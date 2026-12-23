<script lang="ts">
  /**
   * 2x and 2^x side by side. One step to the right adds 2 to the line and
   * doubles the curve. They're level at 1 and at 2, and then they aren't.
   */
  import { Coordinates, Line, Mafs, MovablePoint, Plot, Point, Tex, Text, type Constraint } from 'svelte-mafs';
  import { frac } from './algebra';

  const [LEAST, MOST] = [-3, 5];
  let x = $state(1);
  const line = (at: number) => 2 * at;
  const curve = (at: number) => 2 ** at;
  /** 2 to a negative power is one over a whole number. */
  const curveTex = (at: number) => (at < 0 ? frac(1, 2 ** -at) : String(curve(at)));

  /** Where they are, and the two stops before it. */
  const stops = $derived([x - 2, x - 1, x]);
  const whole: Constraint = ([at]) => [Math.min(MOST, Math.max(LEAST, Math.round(at))), 0];
</script>

<div class="widget">
  <p class="try">Take one step to the right, then another. What happens to each height?</p>

  <div class="body">
    <div class="stage">
      <Mafs width={312} height={300} viewBox={{ x: [-3.7, 5.7], y: [-8, 35] }} preserveAspectRatio={false} label="Chart of 2 to the x and 2 times x">
        <Coordinates.Cartesian xAxis={false} yAxis={false} />
        <Line.Segment point1={[x, Math.min(0, line(x))]} point2={[x, Math.max(line(x), curve(x))]} color="var(--site-fg-muted)" weight={1.5} svg={{ 'stroke-dasharray': '4 4' }} />
        <Plot.OfX y={line} color="var(--ink-red)" weight={2.5} />
        <Plot.OfX y={curve} color="var(--ink-sea)" weight={2.5} />
        <Coordinates.Cartesian grid={false} />
        <Text x={3.85} y={24} latex="2^x" color="var(--ink-sea-text)" size={17} />
        <Text x={4.5} y={4.6} latex="2x" color="var(--ink-red-text)" size={17} />
        <Point {x} y={line(x)} color="var(--ink-red)" />
        <Point {x} y={curve(x)} color="var(--ink-sea)" />
        <!-- With a step of 0.6, every arrow key gets to the next whole number. -->
        <MovablePoint bind:x y={0} color="var(--ink-orange)" step={0.6} constrain={whole} label="Value of x" says={String(x)} />
      </Mafs>
    </div>

    <div class="side">
      <table>
        <thead>
          <tr>
            <th scope="row" aria-label="x"><Tex math="x" /></th>
            {#each stops as at}<th scope="col" aria-label={`x is ${at}`}><Tex math={String(at)} /></th>{/each}
          </tr>
        </thead>
        <tbody>
          <tr class="line">
            <th scope="row" aria-label="2x"><Tex math="2x" /></th>
            {#each stops as at}<td><Tex math={String(line(at))} /></td>{/each}
          </tr>
          <tr class="curve">
            <th scope="row" aria-label="2 to the x"><Tex math="2^x" /></th>
            {#each stops as at}<td><Tex math={curveTex(at)} /></td>{/each}
          </tr>
        </tbody>
      </table>
      <p class="sr-only" role="status">At {x} the line is at {line(x)} and the curve is at {curve(x)}.</p>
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
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
    overflow: hidden;
    user-select: none;
    -webkit-user-select: none;
  }
  .stage :global(svg) {
    display: block;
    width: 100%;
    height: 300px;
  }

  .widget table {
    display: table;
    width: 100%;
    margin: 0;
    table-layout: fixed;
    font-size: 1.1rem;
  }
  .widget :is(th, td) {
    height: 2.7rem;
    padding: 0.3rem 0;
    text-align: center;
  }
  .widget th[scope='row'] {
    text-align: left;
  }
  .widget tbody tr:last-child > * {
    border-bottom: 0;
  }
  /* Where they are now. The other two columns are the way there. */
  .widget tr > :last-child {
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, var(--ink-orange) 14%, transparent);
  }
  .line {
    color: var(--ink-red-text);
  }
  .curve {
    color: var(--ink-sea-text);
  }
</style>
