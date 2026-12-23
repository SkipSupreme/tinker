<script lang="ts">
  /**
   * From the circle to the wave.
   *   trace  the height of the walking point, drawn out along the distance it has walked
   *   pair   a second point a quarter turn ahead: its height is the first one's cosine
   *   match  A sin(kx + φ), pulled into shape by its top, its start and its end
   */
  import { Circle, clamp, Line, Mafs, MovablePoint, Plot, Point, Tex, Text, type Constraint, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { sum, term, tidy } from './algebra';
  import { catchOn, follow, onCircle, piTex, TAU } from './angles';
  import { fmt } from './row-vectors';

  type Show = 'trace' | 'pair' | 'match';
  const { show = 'trace' }: { show?: Show } = $props();
  const { PI } = Math;

  // --- trace and pair. The circle's chart is 2.8 wide and the wave's chart beside it is as wide as 4.2 of the same units.
  const LAPS = 2 * TAU;
  const UP: Vec2 = [-1.6, 1.4];
  const WAVE: Vec2 = [-0.5, LAPS + 0.75];
  /** From a spot on the wave's chart to the same spot counted on the circle's chart, which draws every level line through both. */
  const beyond = (at: number) => 1.4 + (4.2 * (at - WAVE[0])) / (WAVE[1] - WAVE[0]);
  const QUARTERS = Array.from({ length: 9 }, (_, i) => (i * PI) / 2);
  let theta = $state(1);
  const [x, y] = $derived(onCircle(theta));
  const ahead = $derived(onCircle(theta + PI / 2));
  const alongRim: Constraint = (p) => {
    theta = catchOn(follow(theta, p, 0, LAPS), QUARTERS, 0.04);
    return onCircle(theta);
  };
  const alongWave: Constraint = ([px]) => {
    theta = catchOn(clamp(px, 0, LAPS), QUARTERS, 0.09);
    return [theta, Math.sin(theta)];
  };
  /** The little square between the two spokes. */
  const corner = $derived([[0.14, 0], [0.14, 0.14], [0, 0.14]].map(([a, b]): Vec2 => [a * x - b * y, a * y + b * x]));

  // --- match. One wave starts at `start`, is `long` long, and is `tall` high.
  const VIEW: { x: Vec2; y: Vec2 } = { x: [-PI - 1.4, 3 * PI + 0.5], y: [-3.1, 3.1] };
  /** The waves start a little further in than the chart, which leaves a margin for the heights. */
  const WIDE: Vec2 = [-PI - 0.45, VIEW.x[1]];
  const EIGHTH = PI / 4;
  const snap = (v: number) => EIGHTH * Math.round(v / EIGHTH);
  interface Wave {
    tall: number;
    start: number;
    long: number;
  }
  const PLAIN: Wave = { tall: 1, start: 0, long: TAU };
  const TARGETS: Wave[] = [
    { ...PLAIN, tall: 2 },
    { ...PLAIN, long: PI },
    { ...PLAIN, start: -PI / 2 },
    { tall: 1.5, start: -PI / 4, long: PI },
  ];
  let round = $state(0);
  let mine = $state<Wave>({ ...PLAIN });
  let done = $state(false);
  let stage = $state<HTMLDivElement>();
  const target = $derived(TARGETS[round]);
  const heightOf = ({ tall, start, long }: Wave) => (at: number) => tall * Math.sin((TAU * (at - start)) / long);
  /** Many settings draw the same wave, so this compares the waves. */
  const landed = $derived.by(() => {
    const [a, b] = [heightOf(mine), heightOf(target)];
    return Array.from({ length: 20 }, (_, i) => 0.37 * i).every((at) => Math.abs(a(at) - b(at)) < 1e-6);
  });

  function change(part: Partial<Wave>) {
    Object.assign(mine, part);
    if (!landed || done) return;
    done = true;
    celebrateCorrect(stage!);
  }
  const pullStart: Constraint = ([px]) => {
    change({ start: clamp(snap(px), -PI, Math.min(PI, 3 * PI - mine.long)) });
    return [mine.start, 0];
  };
  const pullEnd: Constraint = ([px]) => {
    change({ long: clamp(snap(px - mine.start), PI, 3 * PI - mine.start) });
    return [mine.start + mine.long, 0];
  };
  const pullTop: Constraint = ([, py]) => {
    change({ tall: clamp(Math.round(2 * py) / 2, 0.5, 2.5) });
    return [mine.start + mine.long / 4, mine.tall];
  };
  function begin(next: number) {
    round = next % TARGETS.length;
    mine = { ...PLAIN };
    done = false;
  }
  const formula = $derived.by(() => {
    const k = TAU / mine.long;
    const inside = sum(term(tidy(k), 'x'), piTex(-k * mine.start));
    return `y = ${term(tidy(mine.tall), `\\sin(${inside})`)}`;
  });
  const untouched = $derived(mine.tall === 1 && mine.start === 0 && mine.long === TAU);
</script>

<div class="widget">
  <p class="try">
    {#if show === 'trace'}
      Take the point around the circle twice. What does its height draw?
    {:else if show === 'pair'}
      Blue is always a quarter turn ahead. Which wave gets to the top first, and by how much?
    {:else}
      Pull the three handles until the orange wave lies on the dashed one. Which number does each handle change?
    {/if}
  </p>

  {#if show === 'match'}
    <div class="stage" bind:this={stage}>
      <Mafs width={600} height={340} viewBox={VIEW} preserveAspectRatio={false} label="Your wave and a dashed wave to match">
        {#each [-1, 0, 1, 2, 3] as n (n)}
          <Line.Segment point1={[n * PI, -2.6]} point2={[n * PI, 3.1]} color={n === 0 ? 'var(--mafs-line-color)' : 'var(--mafs-grid-color)'} weight={1} />
          <Text x={n * PI} y={-2.82} latex={piTex(n * PI)} size={15} />
        {/each}
        {#each [-2, -1, 1, 2] as h (h)}
          <Line.Segment point1={[WIDE[0], h]} point2={[WIDE[1], h]} color="var(--mafs-grid-color)" weight={1} />
          <Text x={VIEW.x[0] + 0.475} y={h} latex={String(h)} size={15} />
        {/each}
        <Line.Segment point1={[WIDE[0], 0]} point2={[WIDE[1], 0]} color="var(--mafs-line-color)" weight={1} />
        <Plot.OfX y={heightOf(target)} domain={WIDE} color="var(--ink-teal)" weight={5} style="dashed" />
        <Plot.OfX y={heightOf(mine)} domain={WIDE} color="var(--ink-orange)" weight={3} />
        <Line.Segment point1={[mine.start, 0]} point2={[mine.start + mine.long, 0]} color="var(--ink-orange)" weight={5} />
        <MovablePoint x={mine.start} y={0} constrain={pullStart} step={EIGHTH} color="var(--ink-orange)" label="Start of the wave" />
        <MovablePoint x={mine.start + mine.long} y={0} constrain={pullEnd} step={EIGHTH} color="var(--ink-orange)" label="End of one wave" />
        <MovablePoint x={mine.start + mine.long / 4} y={mine.tall} constrain={pullTop} step={0.5} color="var(--ink-orange)" label="Top of the wave" />
      </Mafs>
    </div>
    <div class="foot">
      <span class="formula"><Tex math={formula} /></span>
      <p role="status">{landed ? "That's it." : `Wave ${round + 1} of ${TARGETS.length}`}</p>
      <button type="button" disabled={untouched} onclick={() => begin(round)}>Reset</button>
      <button type="button" onclick={() => begin(round + 1)}>Next</button>
    </div>
  {:else}
    <div class="stage both">
      <Mafs width={280} height={300} viewBox={{ x: [-1.4, 1.4], y: UP }} label="A point walking around the unit circle">
        {#each [-1, 1] as h (h)}
          <Line.Segment point1={[-0.9, h]} point2={[beyond(WAVE[1]), h]} color="var(--mafs-grid-color)" weight={1} />
          <Text x={-1.15} y={h} latex={String(h)} size={15} />
        {/each}
        <Line.Segment point1={[-1.3, 0]} point2={[beyond(WAVE[1]), 0]} color="var(--mafs-line-color)" weight={1} />
        <Circle center={[0, 0]} radius={1} color="var(--site-fg-muted)" weight={1.5} />
        <Plot.Parametric xy={(t) => onCircle(t)} t={[0, Math.min(theta, TAU)]} color="var(--ink-orange)" weight={4} />
        {#if show === 'pair'}
          <Line.Segment point1={corner[0]} point2={corner[1]} color="var(--site-fg-muted)" weight={1.5} />
          <Line.Segment point1={corner[1]} point2={corner[2]} color="var(--site-fg-muted)" weight={1.5} />
          <Line.Segment point1={[0, 0]} point2={ahead} color="var(--site-fg)" weight={2} />
          <Line.Segment point1={[ahead[0], 0]} point2={ahead} color="var(--ink-sea)" weight={5} />
          <Line.Segment point1={ahead} point2={[beyond(theta), ahead[1]]} color="var(--ink-sea)" weight={1.5} svg={{ 'stroke-dasharray': '4 5' }} />
          <Point x={ahead[0]} y={ahead[1]} color="var(--ink-sea)" />
        {/if}
        <Line.Segment point1={[0, 0]} point2={[x, y]} color="var(--site-fg)" weight={2} />
        <Line.Segment point1={[x, 0]} point2={[x, y]} color="var(--ink-red)" weight={5} />
        <Line.Segment point1={[x, y]} point2={[beyond(theta), y]} color="var(--ink-red)" weight={1.5} svg={{ 'stroke-dasharray': '4 5' }} />
        <MovablePoint {x} {y} constrain={alongRim} color="var(--ink-orange)" label="Point on the circle" />
      </Mafs>
      <Mafs width={420} height={300} viewBox={{ x: WAVE, y: UP }} preserveAspectRatio={false} label="Its height, drawn against the distance it has walked">
        {#each [0, 1, 2, 3, 4] as n (n)}
          <Line.Segment point1={[n * PI, -1.2]} point2={[n * PI, 1.2]} color="var(--mafs-grid-color)" weight={1} />
          <Text x={n * PI} y={-1.4} latex={piTex(n * PI)} size={15} />
        {/each}
        {#if show === 'pair'}
          <Plot.OfX y={Math.cos} domain={[0, LAPS]} color="var(--ink-sea)" weight={3} />
          <Plot.OfX y={Math.sin} domain={[0, LAPS]} color="var(--ink-red)" weight={3} />
          <Line.Segment point1={[theta, -1.2]} point2={[theta, 1.2]} color="var(--site-fg-muted)" weight={1.5} />
          <Point x={theta} y={x} color="var(--ink-sea)" />
        {:else}
          <Plot.OfX y={Math.sin} domain={[0, theta]} color="var(--ink-red)" weight={3} />
          <Line.Segment point1={[theta, 0]} point2={[theta, y]} color="var(--ink-red)" weight={5} />
        {/if}
        <Line.Segment point1={[0, 0]} point2={[theta, 0]} color="var(--ink-orange)" weight={4} />
        <MovablePoint x={theta} {y} constrain={alongWave} color="var(--ink-orange)" label="Point on the wave" />
      </Mafs>
    </div>
    <dl>
      <div class="orange"><dt>walked</dt><dd>{fmt(theta, 2)}</dd></div>
      <div class="red"><dt>{show === 'pair' ? 'sine' : 'height'}</dt><dd>{fmt(y, 2)}</dd></div>
      {#if show === 'pair'}<div class="sea"><dt>cosine</dt><dd>{fmt(x, 2)}</dd></div>{/if}
    </dl>
  {/if}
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
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  /* The widths of the two charts, so that they come out equally high. */
  .both { display: grid; grid-template-columns: 280fr 420fr; }

  dl { display: flex; flex-wrap: wrap; gap: 0.3rem 1.75rem; }
  dl div { display: flex; align-items: baseline; gap: 0.6rem; }
  dd { color: var(--site-fg); font-size: 1.25rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  .orange { color: var(--ink-orange-text); }
  .red { color: var(--ink-red-text); }
  .sea { color: var(--ink-sea-text); }

  .foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 0.5rem 0.75rem; }
  .foot p { flex: 1; font-weight: 600; white-space: nowrap; }
  .formula { flex: 1 0 100%; min-height: 2.2rem; font-size: 1.25rem; white-space: nowrap; }
  button {
    padding: 0.4rem 1rem;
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
    .formula { flex: 0 0 15rem; }
  }
</style>
