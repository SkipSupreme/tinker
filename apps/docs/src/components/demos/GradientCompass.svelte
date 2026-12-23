<script lang="ts">
  /**
   * Standing on the module's hill and choosing which way to go.
   *   fog    find the steepest way up, a level way and the steepest way down by feel
   *   mix    the slope in any direction, put together from the slopes east and north
   *   field  the gradient as an arrow, wherever you stand
   *   down   a loss instead of a hill, and steps with its gradient or against it
   */
  import { untrack } from 'svelte';
  import { Circle, Coordinates, Line, Mafs, MovablePoint, Plot, Point, Text, Vector, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { TAU, catchOn, onCircle, roundSum } from './angles';
  import { GRID, HILL, HILL_LINES, HILL_NUMBERS, MAP, edgeMarks, heightAt, levelLine, multiples, placeAt, slopesAt, type Contour, type Ground, type Mark } from './height-map';
  import { clamp, factor, fmt, tenths } from './row-vectors';

  interface Props {
    show?: 'fog' | 'mix' | 'field' | 'down';
  }
  const { show = 'fog' }: Props = $props();

  // --- fog and mix: one spot, and an arrow one unit long that turns around it
  const HOME: Vec2 = [1, 0];
  /** Centered on that spot, with room around the ring for a thumb and a label. */
  const NEARBY = { ...MAP, viewBox: { x: [HOME[0] - 2.5, HOME[0] + 2.5] as Vec2, y: [-1.554, 1.554] as Vec2 } };
  const LABELS = 1.38;
  const [EAST, NORTH] = slopesAt(HILL, HOME);
  const UPHILL = Math.atan2(NORTH, EAST);
  const QUARTER = TAU / 4;
  const around = (angle: number) => ((angle % TAU) + TAU) % TAU;
  const out = (angle: number, far = 1): Vec2 => [HOME[0] + onCircle(angle, far)[0], HOME[1] + onCircle(angle, far)[1]];
  const slopeToward = (angle: number) => EAST * Math.cos(angle) + NORTH * Math.sin(angle);

  const GOALS = [
    { says: 'steepest way up', ring: 'up', ways: [UPHILL] },
    { says: 'a level way', ring: 'level', ways: [UPHILL - QUARTER, UPHILL + QUARTER] },
    { says: 'steepest way down', ring: 'down', ways: [UPHILL + 2 * QUARTER] },
  ].map((goal) => ({ ...goal, ways: goal.ways.map(around) }));
  /** East first and then counterclockwise, the way angles go. */
  const COMPASS = ['E', 'N', 'W', 'S'];
  /** The arrow catches on these, because a thumb could not stop on them exactly. */
  const STOPS = [...GOALS.flatMap((goal) => goal.ways), 0, QUARTER, 2 * QUARTER, 3 * QUARTER, TAU];

  // In the mix it starts at [-0.6, 0.8], where both parts go up.
  let angle = $state(untrack(() => (show === 'mix' ? Math.atan2(4, -3) : 0)));
  const tip = $derived(out(angle));
  const legs = $derived(onCircle(angle));
  const slope = $derived(slopeToward(angle));
  const parts = $derived(roundSum(EAST * legs[0], NORTH * legs[1]));

  /** Which directions have been tried, in steps of 2 degrees. The chart under the fog shows only those. */
  const STEP = TAU / 180;
  const NOTHING = () => Array.from({ length: 180 }, () => false);
  let tried = $state(NOTHING());
  const DEGREES = 360 / TAU;
  const trace = $derived(
    tried.map((yes, k) => (yes ? `M${2 * k} ${slopeToward(k * STEP)}L${2 * k + 2} ${slopeToward((k + 1) * STEP)}` : '')).join(''),
  );

  function turn([x, y]: Vec2): Vec2 {
    const caught = catchOn(around(Math.atan2(y - HOME[1], x - HOME[0])), STOPS, 0.08);
    // Exactly one of the stops, or a goal would not recognize it.
    const to = caught === TAU ? 0 : caught;
    // It got there the short way round, through everything in between.
    const swing = Math.atan2(Math.sin(to - angle), Math.cos(to - angle));
    const steps = Math.ceil(Math.abs(swing) / STEP);
    for (let k = 0; k <= steps; k++) tried[Math.floor(around(angle + (swing * k) / Math.max(steps, 1)) / STEP) % 180] = true;
    angle = to;
    return out(to);
  }

  const WAVE_GRID = `${[90, 180, 270, 360].map((d) => `M${d} -3V3`).join('')}M-10 -2H370M-10 2H370`;

  let done = $state([false, false, false]);
  let lifted = $state(untrack(() => show !== 'fog'));
  let widget: HTMLDivElement;
  $effect(() => {
    if (show !== 'fog') return;
    const at = GOALS.findIndex((goal, i) => !done[i] && goal.ways.includes(angle));
    if (at === -1) return;
    // Only if you stop there. Sweeping past would tick all three before you noticed anything.
    const timer = setTimeout(() => {
      done[at] = true;
      if (!done.every(Boolean)) return;
      lifted = true;
      celebrateCorrect(widget);
    }, 350);
    return () => clearTimeout(timer);
  });
  function fogBack() {
    lifted = false;
    done = [false, false, false];
    tried = NOTHING();
  }

  // --- field and down: a dot that goes anywhere, and the gradient there
  const LOSS: Ground = { top: 0, xx: 1, xy: 0, yy: 2 };
  const LOSS_LINES: Contour[] = multiples(1, 1, 8).reverse().map((level) => ({ level, d: levelLine(LOSS, level), sun: 2 * level }));
  const LOSS_NUMBERS: Mark[] = [1, 2, 3].map((level) => ({ at: placeAt(LOSS, level, (22 * Math.PI) / 180)!, latex: String(level) }));
  const ground = $derived(show === 'down' ? LOSS : HILL);
  const lines = $derived(show === 'down' ? LOSS_LINES : HILL_LINES);
  const marks = $derived(show === 'down' ? edgeMarks('w_1', 'w_2') : edgeMarks('x', 'y'));
  const numbers = $derived(show === 'down' ? LOSS_NUMBERS : HILL_NUMBERS);

  const START: Vec2 = untrack(() => (show === 'down' ? [-1, 0.6] : [1, 0]));
  let x = $state(START[0]);
  let y = $state(START[1]);
  const height = $derived(heightAt(ground, [x, y]));
  const gradient = $derived(slopesAt(ground, [x, y]));
  const steepness = $derived(Math.hypot(...gradient));
  const inMap = ([px, py]: Vec2): Vec2 => [clamp(tenths(px), -1.8, 1.8), clamp(tenths(py), -1, 1)];

  /** At full length the arrow would leave the map. For a loss, the part we draw is one step. */
  const drawn = $derived(show === 'down' ? 0.1 : 0.25);
  const head = $derived<Vec2>([x + drawn * gradient[0], y + drawn * gradient[1]]);
  /** The mark of a right angle, between the arrow and the line it crosses. On the side where the arrow's legs are not. */
  const corner = $derived.by(() => {
    const [ax, ay] = gradient.map((part) => (0.2 * part) / steepness);
    const side = gradient[0] * gradient[1] < 0 ? -1 : 1;
    const [bx, by] = [-side * ay, side * ax];
    return `M${x + bx} ${y + by}l${ax} ${ay}L${x + ax} ${y + ay}`;
  });

  let trail = $state<Vec2[]>([]);
  const offMap = $derived(Math.abs(head[0]) > 2 || Math.abs(head[1]) > 1.2);
  /** To the tip of the arrow, or as far the other way. */
  function step(way: 1 | -1) {
    trail.push([x, y]);
    [x, y] = [x + way * drawn * gradient[0], y + way * drawn * gradient[1]];
  }
  function startOver() {
    trail = [];
    [x, y] = START;
  }
  const losses = $derived([...trail, [x, y] as Vec2].slice(-4).map((p) => fmt(heightAt(LOSS, p), 2)));
</script>

{#snippet leg(from: Vec2, to: Vec2, color: string)}
  <Line.Segment point1={from} point2={to} {color} weight={2.5} svg={{ 'stroke-dasharray': '6 5' }} />
{/snippet}

<!-- With a pale edge, because orange and teal are hard to see on yellow. -->
{#snippet arrow(tail: Vec2, tip: Vec2, color: string)}
  <Line.Segment point1={tail} point2={tip} color="var(--demo-stage)" weight={7} />
  <Vector {tail} {tip} {color} weight={3.5} />
{/snippet}

<!-- The line you are standing on is drawn thicker. -->
{#snippet terrain(at: number)}
  {#if lifted}
    {#each lines as { level, d, sun } (level)}<path {d} class="level" style:--sun="{sun}%" />{/each}
  {/if}
  <path d={GRID} class="grid" />
  {#if lifted && show !== 'down' && at < HILL.top}<path d={levelLine(HILL, at)} class="here" />{/if}
{/snippet}

<!-- On the ring, out past where the handle can cover it. -->
{#snippet onRing(angle: number, says: string, color: string)}
  <Text x={out(angle, LABELS)[0]} y={out(angle, LABELS)[1]} latex={`\\text{${says}}`} size={16} {color} />
{/snippet}

<div class="widget" bind:this={widget}>
  <p class="try">
    {#if show === 'fog'}
      You're on the hill in thick fog. Turn the arrow, stop where it matters, and find all three.
    {:else if show === 'mix'}
      Turn the arrow until the two parts cancel. Where does it point?
    {:else if show === 'field'}
      Drag the dot around the hill. Where is the arrow longest, and where is there none?
    {:else}
      This ground is a loss, so you want to step down. With the arrow, or against it?
    {/if}
  </p>

  {#if show === 'fog' || show === 'mix'}
    <div class={['stage', 'map', { fog: !lifted }]}>
      <Mafs {...NEARBY} label="A dot, and an arrow that turns around it">
        {@render terrain(heightAt(HILL, HOME))}
        <Circle center={HOME} radius={1} color="var(--site-fg-muted)" weight={1.5} />
        {#each COMPASS as name, k (name)}{@render onRing(k * QUARTER, name, 'var(--site-fg-muted)')}{/each}
        {#if show === 'fog'}
          {#each GOALS as goal, i (goal.says)}
            {#if done[i]}
              {#each goal.ways as way (way)}
                <Line.Segment point1={HOME} point2={out(way)} color="var(--ink-teal)" weight={2} svg={goal.ring === 'level' ? { 'stroke-dasharray': '5 5' } : undefined} />
                {@render onRing(way, goal.ring, 'var(--ink-teal-text)')}
              {/each}
            {/if}
          {/each}
        {:else}
          {@render leg(HOME, [tip[0], HOME[1]], 'var(--ink-sea)')}
          {@render leg([tip[0], HOME[1]], tip, 'var(--ink-red)')}
        {/if}
        {@render arrow(HOME, tip, 'var(--ink-orange)')}
        <Point x={HOME[0]} y={HOME[1]} color="var(--site-fg)" />
        <MovablePoint x={tip[0]} y={tip[1]} constrain={turn} color="var(--ink-orange)" label="Tip of the arrow" />
      </Mafs>
    </div>
  {:else}
    <div class="stage map">
      <Mafs {...MAP} label={show === 'down' ? 'A loss seen from above, lowest in the middle' : 'The hill seen from above'}>
        {@render terrain(height)}
        {#each marks as { at, latex } (at)}<Text x={at[0]} y={at[1]} {latex} size={14} />{/each}
        {#each numbers as { at, latex } (latex)}<Text x={at[0]} y={at[1]} {latex} size={14} color="var(--ink-sun-text)" />{/each}
        {#if steepness > 0 && show === 'field'}
          <path d={corner} class="corner" />
          {@render leg([x, y], [head[0], y], 'var(--ink-sea)')}
          {@render leg([head[0], y], head, 'var(--ink-red)')}
        {/if}
        {#each trail as p, i (i)}
          <Line.Segment point1={p} point2={trail[i + 1] ?? [x, y]} color="var(--ink-orange)" weight={2} />
          <Point x={p[0]} y={p[1]} color="var(--ink-orange)" />
        {/each}
        {@render arrow([x, y], head, 'var(--ink-teal)')}
        <MovablePoint bind:x={() => x, (to) => ((trail = []), (x = to))} bind:y constrain={inMap} color="var(--ink-orange)" label={show === 'down' ? 'Where the two weights are' : 'Where you are on the hill'} />
      </Mafs>
    </div>
  {/if}

  {#if show === 'fog'}
    <div class="row">
      <p>Slope this way <strong class="orange">{fmt(slope, 2)}</strong></p>
      <ul class="goals">
        {#each GOALS as goal, i (goal.says)}
          <li class={{ met: done[i] }}><span class="tick" aria-hidden="true">{done[i] ? '✓' : ''}</span>{goal.says}<span class="sr-only">{done[i] ? ', found' : ', not yet'}</span></li>
        {/each}
      </ul>
    </div>
    <div>
      <div class="stage wave">
        <Mafs width={740} height={170} viewBox={{ x: [-10, 370], y: [-2.9, 2.9] }} preserveAspectRatio={false} label="The slope in every direction tried so far">
          <path d={WAVE_GRID} class="grid" />
          {#if lifted}
            <Plot.OfX y={(degrees) => slopeToward(degrees / DEGREES)} domain={[0, 360]} color="var(--ink-sea)" weight={2.5} />
          {:else}
            <path d={trace} class="trace" />
          {/if}
          <Line.Segment point1={[-10, 0]} point2={[370, 0]} color="var(--mafs-fg)" weight={1} />
          <Coordinates.Cartesian grid={false} xAxis={false} />
          <Point x={angle * DEGREES} y={slope} color="var(--ink-orange)" />
        </Mafs>
      </div>
      <p class="ways" aria-hidden="true">{#each ['east', 'north', 'west', 'south', 'east'] as way, k (k)}<span style:left="{((10 + 90 * k) / 380) * 100}%">{way}</span>{/each}</p>
    </div>
    <div class="row">
      <p role="status">{lifted ? 'You were on the thick line. Which way runs along it?' : ''}</p>
      <button type="button" onclick={() => (lifted ? fogBack() : (lifted = true))}>{lifted ? 'Bring the fog back' : 'Lift the fog'}</button>
    </div>
  {:else if show === 'mix'}
    <dl class="sum">
      <div><dt>going east</dt><dd>{fmt(EAST, 0)} × {factor(legs[0], 3)}</dd><dd class="sea">{fmt(parts[0], 2)}</dd></div>
      <div><dt>going north</dt><dd>{fmt(NORTH, 0)} × {factor(legs[1], 3)}</dd><dd class="red">{fmt(parts[1], 2)}</dd></div>
      <div class="total" aria-live="polite"><dt>slope this way</dt><dd></dd><dd class="orange">{fmt(parts[2], 2)}</dd></div>
    </dl>
  {:else if show === 'field'}
    <div class="row">
      <p>Gradient <strong>[<span class="sea">{fmt(gradient[0])}</span>, <span class="red">{fmt(gradient[1])}</span>]</strong></p>
      <p>Its length <strong class="teal">{fmt(steepness, 2)}</strong></p>
    </div>
    <p class="note">The arrow is drawn at a quarter of its length, so that it stays on the map.</p>
  {:else}
    <div class="row">
      <div class="chips">
        <button type="button" onclick={() => step(1)} disabled={offMap}>With the arrow</button>
        <button type="button" onclick={() => step(-1)}>Against it</button>
      </div>
      <button type="button" onclick={startOver} disabled={trail.length === 0 && x === START[0] && y === START[1]}>Reset</button>
    </div>
    <p class="losses" role="status">Loss <strong>{losses.join(' → ')}</strong></p>
    <p class="note">The arrow is the gradient, drawn at a tenth of its length. A step goes that far.</p>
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
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }

  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  .fog { background: radial-gradient(closest-side, var(--demo-stage) 40%, color-mix(in srgb, var(--river-foam) 45%, var(--demo-stage))); }
  .grid, .here, .corner, .trace { fill: none; vector-effect: non-scaling-stroke; }
  .grid { stroke: var(--mafs-grid-color); stroke-width: 1; }
  .level {
    fill: color-mix(in srgb, var(--ink-sun) var(--sun), var(--demo-stage));
    stroke: color-mix(in srgb, var(--ink-sun-text) 55%, transparent);
    stroke-width: 1.25;
    vector-effect: non-scaling-stroke;
  }
  .here { stroke: var(--ink-sun-text); stroke-width: 3; }
  .corner { stroke: var(--site-fg); stroke-width: 1.5; }
  .trace { stroke: var(--ink-sea); stroke-width: 2.5; stroke-linecap: round; }
  /* Numbers sit on top of the lines, so each one brings its own background. */
  .map :global(.mafs-label) {
    padding: 0 0.2em;
    border-radius: 3px;
    background: color-mix(in srgb, var(--demo-stage) 75%, transparent);
  }
  .fog :global(.mafs-label) { background: none; }

  .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1.5rem; }
  strong { font-family: var(--font-mono); font-size: 1.4rem; font-variant-numeric: tabular-nums; }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }
  .teal { color: var(--ink-teal-text); }
  .orange { color: var(--ink-orange-text); }
  .note { font-size: 0.9rem; color: var(--site-fg-muted); }

  .ways {
    position: relative;
    height: 1.4rem;
    margin-top: 0.2rem;
    font-size: 0.875rem;
    color: var(--site-fg-muted);
  }
  .ways span { position: absolute; transform: translateX(-50%); }

  .goals { display: flex; flex-wrap: wrap; gap: 0.3rem 1.25rem; margin: 0; padding: 0; list-style: none; }
  .goals li { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
  .tick {
    display: grid;
    place-items: center;
    width: 1.35rem;
    height: 1.35rem;
    border: 1.5px solid var(--input-border);
    border-radius: 50%;
    font-size: 0.85rem;
    font-weight: 700;
  }
  .met { color: var(--ok-text); font-weight: 600; }
  .met .tick { border-color: var(--ok-text); }

  .sum { max-width: 26rem; margin: 0; font-variant-numeric: tabular-nums; }
  .sum > div { display: grid; grid-template-columns: 6.75rem 1fr 4rem; align-items: baseline; padding: 0.2rem 0; white-space: nowrap; }
  .sum .total { border-top: 1.5px solid var(--input-border); }
  .sum dt, .sum dd { margin: 0; }
  .sum dd { font-family: var(--font-mono); }
  .sum dd:last-child { font-size: 1.2rem; font-weight: 700; text-align: right; }

  .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  button {
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  button:hover { border-color: var(--river); }
  button:disabled { border-color: var(--site-border); color: var(--site-fg-muted); cursor: default; }

  @media (max-width: 640px) {
    .wave :global(svg) { height: 130px; }
    .losses strong { font-size: 1.05rem; }
  }
  @media (max-width: 480px) {
    .sum { font-size: 0.875rem; }
    .sum > div { grid-template-columns: 5rem 1fr 3.4rem; }
    .sum dd:last-child { font-size: 1rem; }
  }
</style>
