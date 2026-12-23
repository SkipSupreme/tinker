<script lang="ts">
  /**
   * Zoom in on a curve and it turns into a straight line, unless you picked a corner.
   * The map shows where you are. The lens is the orange square on the map, blown up.
   */
  import { Coordinates, Line, Mafs, MovablePoint, Plot, Point, Polygon, Tex, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { speak } from '../../lib/speak';

  interface Curve {
    math: string;
    f: (x: number) => number;
    /** How far from 0 the point may go before it leaves the map. */
    end: number;
  }
  const CURVES: Curve[] = [
    { math: 'x^2', f: (x) => x * x, end: 1.5 },
    { math: '\\sin x', f: Math.sin, end: 3 },
    { math: '\\lvert x \\rvert', f: Math.abs, end: 2.6 },
  ];
  let curve = $state.raw(CURVES[0]);
  const f = $derived(curve.f);

  let at = $state(0.6);
  let power = $state(0);
  const zoom = $derived(10 ** power);

  /** Half the width of the lens, a little more than the ruler needs. */
  const HALF = 1.25;
  /**
   * The curve as the lens shows it, with the point at (0, 0). It's the function that gets scaled
   * and not the picture, because Safari draws nothing in a picture that is 0.0025 wide.
   */
  const seen = $derived((u: number) => zoom * (f(at + u / zoom) - f(at)));
  /** Touches the curve at 1 to each side of the point. */
  const ruler = $derived((u: number) => (seen(-1) * (1 - u) + seen(1) * (1 + u)) / 2);

  /** The widest gap between curve and ruler, in percent of the lens's width. */
  const gap = $derived.by(() => {
    let widest = 0;
    for (let u = -1; u <= 1; u += 1 / 128) widest = Math.max(widest, Math.abs(seen(u) - ruler(u)));
    return (100 * widest) / (2 * HALF);
  });
  const shown = $derived(gap < 1e-6 ? '0%' : gap < 0.01 ? 'under 0.01%' : `${Number(gap.toPrecision(2))}%`);

  const corner = $derived(curve === CURVES[2] && at === 0);
  const note = $derived.by(() => {
    if (corner) return zoom < 100 ? 'A corner. Keep zooming.' : 'You found it. A corner is a corner at every zoom.';
    return gap < 0.5 ? "You can't tell the curve from the ruler any more." : 'The curve still bends away from the ruler.';
  });
  let lens = $state<HTMLDivElement>();
  let found = false;
  function check() {
    if (found || !corner || zoom < 100 || !lens) return;
    found = true;
    celebrateCorrect(lens);
  }

  function onCurve([x]: Vec2): Vec2 {
    const next = Math.round(Math.max(-curve.end, Math.min(curve.end, x)) * 100) / 100;
    // The pull of 0 is weaker than one press of an arrow key, so a key can leave it.
    const landed = Math.abs(next) < 0.12 ? 0 : next;
    return [landed, f(landed)];
  }
  function move(x: number) {
    at = x;
    check();
  }
  function pick(next: Curve) {
    curve = next;
    at = Math.max(-next.end, Math.min(next.end, at));
    power = 0;
  }
  const times = $derived(Number(zoom.toPrecision(2)).toLocaleString('en-US'));
</script>

<div class="widget">
  <p class="try">Drag the point somewhere and zoom in. The dashed line is a ruler. Is there a spot where the curve never lines up with it?</p>
  <div class="picker" role="group" aria-label="Curve">
    {#each CURVES as option (option.math)}
      <button type="button" aria-pressed={curve === option} aria-label={speak(option.math)} onclick={() => pick(option)}><Tex math={option.math} /></button>
    {/each}
  </div>

  <div class="body">
    <div class="stage map">
      <Mafs width={440} height={260} viewBox={{ x: [-3.3, 3.3], y: [-1.2, 2.7] }} label="The whole curve, with a square around the point">
        <Coordinates.Cartesian xAxis={false} yAxis={false} />
        <Plot.OfX y={f} color="var(--ink-sea)" weight={2.5} />
        <Coordinates.Cartesian grid={false} />
        <Polygon
          points={[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]): Vec2 => [at + (HALF * x) / zoom, f(at) + (HALF * y) / zoom])}
          color="var(--ink-orange)"
          weight={2}
          fillOpacity={0.08}
        />
        <MovablePoint
          bind:x={() => at, move}
          y={f(at)}
          constrain={onCurve}
          step={0.15}
          color="var(--ink-orange)"
          label="Point on the curve"
        />
      </Mafs>
    </div>
    <label>
      <span>zoom ×{times}</span>
      <input type="range" min="0" max="3" step="0.05" bind:value={power} oninput={check} aria-label="Zoom" aria-valuetext="{times} times" />
    </label>
    <div class="stage lens" bind:this={lens}>
      <Mafs width={320} height={320} viewBox={{ x: [-HALF, HALF], y: [-HALF, HALF] }} label="The square, blown up">
        <Plot.OfX y={seen} color="var(--ink-sea)" weight={4} />
        <Line.ThroughPoints point1={[-1, seen(-1)]} point2={[1, seen(1)]} color="var(--ink-orange)" weight={2.5} svg={{ 'stroke-dasharray': '8 7' }} />
        <Point x={0} y={0} color="var(--ink-orange)" />
      </Mafs>
    </div>
    <div class="reading">
      <p>Widest gap: <strong>{shown}</strong> of the picture</p>
      <p class="note" role="status">{note}</p>
    </div>
  </div>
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
    min-width: 5rem;
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-size: 1.05rem;
    cursor: pointer;
  }
  button:hover { border-color: var(--river); }
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  .body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.9rem 1.5rem; }
  .stage {
    overflow: hidden;
    background: var(--demo-stage);
    border-radius: var(--radius-lg);
    user-select: none;
    -webkit-user-select: none;
  }
  .stage :global(svg) { width: 100%; height: auto; }
  .lens { width: min(100%, 15rem); margin-inline: auto; border: 3px solid var(--ink-orange); }
  /* These squares keep their size at every zoom, so you can count them to read a slope. */
  .lens :global(svg) {
    background:
      linear-gradient(var(--mafs-grid-color) 1px, transparent 1px) 0 -0.5px / 10% 10%,
      linear-gradient(90deg, var(--mafs-grid-color) 1px, transparent 1px) -0.5px 0 / 10% 10%;
  }

  label { display: flex; align-items: center; gap: 1rem; }
  label span { min-width: 6.5rem; }
  input { flex: 1; }
  .reading { display: grid; gap: 0.25rem; align-content: start; }
  strong { font-size: 1.25rem; color: var(--ink-orange-text); }

  @media (min-width: 700px) {
    .body { grid-template: 'map lens' auto 'zoom lens' auto 'reading lens' 1fr / minmax(0, 1.25fr) minmax(0, 1fr); }
    .map { grid-area: map; }
    label { grid-area: zoom; }
    .reading { grid-area: reading; }
    .lens { grid-area: lens; width: 100%; align-self: start; }
  }
  @media (max-width: 699px) {
    .note { min-height: 3em; }
  }
</style>
