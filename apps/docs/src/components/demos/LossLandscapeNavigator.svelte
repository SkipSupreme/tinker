<script lang="ts">
  /**
   * Gradient descent, drawn all at once. The whole walk follows the sliders as
   * they move, so one number can be felt changing every step of it.
   */
  import { Coordinates, Ellipse, Mafs, MovablePoint, Plot, Tex, type Constraint, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { clamp, fmt, tenths } from './row-vectors';

  interface Props {
    /**
     * dial      one weight, and three things a learning rate can do to it
     * bend      the same, in a valley the learner can make steeper
     * ravine    two directions, with one learning rate between them
     * momentum  the ravine again, for a walk with a memory
     * saddle    a flat spot that is not a bottom
     */
    show?: 'dial' | 'bend' | 'ravine' | 'momentum' | 'saddle';
  }
  let { show = 'ravine' }: Props = $props();
  const oneWeight = $derived(show === 'dial' || show === 'bend');

  const ASKS = {
    dial: 'Slide the learning rate. Can you make all three of these happen?',
    bend: 'Leave the learning rate alone and bend the valley. When does the walk fly apart?',
    ravine: 'Find the learning rate that gets to the ring in the fewest steps.',
    momentum: 'Turn up the memory. Then try both sliders. How few steps does it take to reach the ring and stay in it?',
    saddle: 'The walk stops in the middle. Now drag its start a little way off the line.',
  };

  // svelte-ignore state_referenced_locally
  let rate = $state({ dial: 0.05, bend: 0.4, ravine: 0.02, momentum: 0.09, saddle: 0.1 }[show]);
  let bend = $state(2);
  let memory = $state(0);

  /** How sharply the loss curves: along the chart, then up it. The bottom is at 0 both ways. */
  const curves = $derived<Vec2>(show === 'saddle' ? [1, -1] : oneWeight ? [show === 'bend' ? bend : 2, 0] : [1, 20]);
  const loss = (w: number) => (curves[0] / 2) * w * w;

  // The chart, and how far out the start can go.
  const view = $derived(oneWeight ? { x: 4, low: -2.6, high: 14, tall: 400 } : show === 'saddle' ? { x: 3.4, low: -1.9, high: 1.9, tall: 414 } : { x: 3.4, low: -1.35, high: 1.35, tall: 294 });
  const reach = $derived<Vec2>(oneWeight ? [show === 'bend' ? 1.6 : 2.8, 0] : [3, view.high - 0.25]);
  // svelte-ignore state_referenced_locally
  let x = $state({ dial: 2.5, bend: 1.6, ravine: -2.8, momentum: -2.8, saddle: -2.8 }[show]);
  // svelte-ignore state_referenced_locally
  let y = $state(show === 'saddle' ? 0 : 0.8);
  const start = $derived<Vec2>(oneWeight ? [x, 0] : [x, y]);
  const keep: Constraint = (p) => [clamp(tenths(p[0]), -reach[0], reach[0]), clamp(tenths(p[1]), -reach[1], reach[1])];

  const MOST = 400;
  /** One direction after every step. On a surface like these, the two never affect each other. */
  function walk(from: number, curve: number, eta: number, beta: number): number[] {
    const at = [from];
    let v = 0;
    for (let k = 0; k < MOST; k++) {
      v = beta * v + curve * at[k];
      at.push(at[k] - eta * v);
    }
    return at;
  }
  function walk2(eta: number, beta: number): Vec2[] {
    const up = walk(start[1], curves[1], eta, beta);
    return walk(start[0], curves[0], eta, beta).map((along, k) => [along, up[k]]);
  }
  const RING = 0.1;
  /** The step after which it stays inside the ring, or null if it never does. */
  function arrival(path: Vec2[]): number | null {
    const last = path.findLastIndex((p) => !(Math.hypot(...p) <= RING));
    return last === path.length - 1 ? null : last + 1;
  }

  const path = $derived(walk2(rate, memory));
  const arrived = $derived(arrival(path));
  /** What one step multiplies each direction by. Without a memory, that's all a step does. */
  const by = $derived<Vec2>([1 - rate * curves[0], 1 - rate * curves[1]]);
  /** Below 0 it settles, above 0 it flies apart, and at 0 it bounces forever. */
  const excess = $derived(rate * Math.max(...curves) - 2 * (1 + memory));

  /** The best a walk without a memory can do between these two curves. */
  const plain = $derived(show === 'momentum' ? walk2(2 / (curves[0] + curves[1]), 0) : []);
  const plainArrived = $derived(arrival(plain));

  // Drawing
  let width = $state(740);
  const perPx = $derived<Vec2>([(2 * view.x) / width, (view.high - view.low) / ((width * view.tall) / 740)]);
  const onChart = ([along, up]: Vec2): Vec2 => (oneWeight ? [along, loss(along)] : [along, up]);
  /** As much of a walk as there is to see: until it arrives, or one step past the edge. */
  function visible(whole: Vec2[], until: number | null): Vec2[] {
    const out = whole.findIndex(([along, up]) => Math.abs(along) > view.x || Math.abs(up) > view.high);
    const end = Math.min(until ?? MOST, out === -1 ? MOST : out, oneWeight ? 24 : MOST);
    return whole.slice(0, end + 1).map(onChart);
  }
  const line = (points: Vec2[]) => (points.length > 1 ? `M${points.map((p) => p.join(' ')).join('L')}` : '');
  /** Dots that touch would smear into a thick line, so short steps get none. */
  const dots = (points: Vec2[]) =>
    points.slice(1).filter(([a, b], k) => Math.hypot((a - points[k][0]) / perPx[0], (b - points[k][1]) / perPx[1]) > 7);
  const drawn = $derived(visible(path, arrived));
  const drawnPlain = $derived(visible(plain, plainArrived));

  // dial
  const GOALS = [
    { says: 'Get to the bottom in one step', met: () => by[0] === 0 },
    { says: 'Jump across the valley and still settle', met: () => by[0] < 0 && by[0] > -1 },
    { says: 'Fly apart', met: () => by[0] < -1 },
  ];
  let done = $state([false, false, false]);
  let stage: HTMLDivElement;
  /** On letting go, so that sliding past something does not count as finding it. */
  function look() {
    const at = GOALS.findIndex((goal, i) => !done[i] && goal.met());
    if (show !== 'dial' || x === 0 || at === -1) return;
    done[at] = true;
    celebrateCorrect(stage);
  }

  const lanes = $derived(
    oneWeight ? [{ name: 'w', by: by[0], ink: 'orange' }] : [{ name: show === 'saddle' ? 'sideways' : 'along', by: by[0], ink: 'sea' }, { name: show === 'saddle' ? 'up' : 'across', by: by[1], ink: 'red' }],
  );
  // The parts of the saddle below each level, highest first. Drawn over each other they get bluer going down.
  const HEIGHTS = Array.from({ length: 25 }, (_, k) => k / 6 - 2);
  const WIDTHS = Array.from({ length: 35 }, (_, k) => k / 5 - 3.4);
  const between = (c: number) => `M${HEIGHTS.map((h) => `${-Math.sqrt(c + h * h)} ${h}`).join('L')}L${HEIGHTS.toReversed().map((h) => `${Math.sqrt(c + h * h)} ${h}`).join('L')}Z`;
  const beyond = (c: number) => [1, -1].map((side) => `M${WIDTHS.map((w) => `${w} ${side * Math.sqrt(c + w * w)}`).join('L')}L3.4 ${4 * side}L-3.4 ${4 * side}Z`).join('');
  const SADDLE = [...[6.25, 4, 2.25, 1, 0.25].map(between), ...[0.25, 1, 2.25].map(beyond)];

  const LANE = 1.5;
  const percent = (v: number) => 50 + (50 * clamp(v, -LANE, LANE)) / LANE;
</script>

{#snippet hops(points: Vec2[], ink: string)}
  <path d={line(points)} fill="none" stroke={ink} stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
  {#each dots(points) as [cx, cy], k (k)}
    <ellipse {cx} {cy} rx={3.5 * perPx[0]} ry={3.5 * perPx[1]} fill={ink} />
  {/each}
{/snippet}

<div class="widget">
  <p class="try">{ASKS[show]}</p>

  <div>
    <p class="caption">
      {#if oneWeight}
        <span>height: the loss, <Tex math={show === 'bend' ? 'L = \\tfrac{1}{2}\\lambda w^2' : 'L = w^2'} /></span><span>across: the weight <Tex math="w" /></span>
      {:else}
        <span>A map of the loss, seen from above. The bluer, the lower.</span>
      {/if}
    </p>
    <div class="stage" bind:this={stage} bind:clientWidth={width}>
      <Mafs width={740} height={view.tall} viewBox={{ x: [-view.x, view.x], y: [view.low, view.high] }} preserveAspectRatio={!oneWeight} label={oneWeight ? 'The loss for each value of one weight, and the steps down it' : 'A map of the loss, and the steps across it'}>
        {#if oneWeight}
          <Coordinates.Cartesian yAxis={false} />
          <Plot.OfX y={loss} color="var(--ink-sea)" weight={3} />
        {:else if show === 'saddle'}
          {#each SADDLE as d (d)}
            <path {d} class="level" />
          {/each}
        {:else}
          {#each [5.4, 4.5, 3.6, 2.7, 1.8, 0.9] as r (r)}
            <Ellipse center={[0, 0]} radius={[r, r / Math.sqrt(20)]} color="var(--ink-sea)" weight={1} opacity={0.4} fillColor="var(--ink-sea)" fillOpacity={0.06} />
          {/each}
          <Ellipse center={[0, 0]} radius={[RING, RING]} color="var(--ink-teal)" weight={2.5} fillColor="var(--demo-stage)" fillOpacity={1} />
        {/if}

        {@render hops(drawnPlain, 'var(--ink-sea)')}
        {@render hops(drawn, 'var(--ink-orange)')}
        {#if oneWeight}
          <MovablePoint bind:x y={loss(x)} constrain={([along]) => [keep([along, 0])[0], loss(along)]} color="var(--ink-orange)" label="Where the weight starts" />
        {:else}
          <MovablePoint bind:x bind:y constrain={keep} color="var(--ink-orange)" label="Where the walk starts" />
        {/if}
      </Mafs>
    </div>
  </div>

  {#if show !== 'saddle'}
    <div class="sliders">
      <label>
        <span>learning rate <Tex math="\eta" /> = {rate.toFixed(oneWeight ? 2 : 3)}</span>
        {#if oneWeight}
          <input type="range" min="0.05" max="1.2" step="0.05" bind:value={rate} onchange={look} aria-label="Learning rate" />
        {:else}
          <input type="range" min="0.01" max={show === 'momentum' ? 0.2 : 0.11} step="0.002" bind:value={rate} aria-label="Learning rate" />
        {/if}
      </label>
      {#if show === 'bend'}
        <label><span>curvature <Tex math="\lambda" /> = {fmt(bend)}</span><input type="range" min="0.5" max="6" step="0.5" bind:value={bend} aria-label="Curvature of the valley" /></label>
      {:else if show === 'momentum'}
        <label><span>memory <Tex math="\beta" /> = {memory.toFixed(2)}</span><input type="range" min="0" max="0.95" step="0.05" bind:value={memory} aria-label="Memory" /></label>
      {/if}
    </div>
  {/if}

  {#if show === 'dial'}
    <div class="numbers">
      <span>step</span>{#each [0, 1, 2, 3, 4, 5] as k (k)}<span>{k}</span>{/each}
      <span><Tex math="w" /></span>{#each [0, 1, 2, 3, 4, 5] as k (k)}<b>{fmt(path[k][0], 2)}</b>{/each}
    </div>
    <ul class="goals">
      {#each GOALS as goal, i (goal.says)}
        <li class={{ met: done[i] }}><span class="tick" aria-hidden="true">{done[i] ? '✓' : ''}</span>{goal.says}<span class="sr-only">{done[i] ? ', done' : ', not yet'}</span></li>
      {/each}
    </ul>
  {:else if show === 'momentum'}
    <dl>
      <div><dt><i class="orange"></i>your walk</dt><dd><span role="status">{arrived === null ? (excess > 1e-9 ? 'flies apart' : 'never settles') : `${arrived} steps`}</span></dd></div>
      <div><dt><i class="sea"></i>no memory, best learning rate</dt><dd>{plainArrived} steps</dd></div>
    </dl>
  {:else}
    <div class="lanes">
      <p>{oneWeight ? 'Each step multiplies the distance to the bottom by' : 'Each step multiplies the distance to the middle by'}</p>
      {#each lanes as { name, by, ink } (name)}
        <span class="{ink} name">{#if oneWeight}<Tex math="1 - \eta\lambda" />{:else}{name}{/if}</span>
        <span class="lane"><i class="zone"></i><i class="dot" style:left="{percent(by)}%" style:background="var(--ink-{ink})"></i></span>
        <b class={ink}>{fmt(by, 2)}</b>
      {/each}
      <span class="ticks" aria-hidden="true">{#each [-1, 0, 1] as v (v)}<span style:left="{percent(v)}%"><Tex math={String(v)} /></span>{/each}</span>
    </div>
    <p class="status" role="status">
      {#if show === 'saddle'}
        {#if x === 0 && y === 0}
          It's standing on the level spot. There's no slope to follow, so it stays.
        {:else if y === 0}
          It walked to the middle and stopped. The ground is level there, so there's no slope to follow.
        {:else if drawn.findIndex((p) => Math.hypot(...p) < 1) > 0}
          It slowed down near the middle and then slid away. It left the map after {drawn.length - 1} steps.
        {:else}
          It slid down the side and left the map after {drawn.length - 1} steps.
        {/if}
      {:else if excess > 1e-9}
        {oneWeight ? 'Every step lands further out than the last.' : 'Across the ravine, every step lands further out than the last.'} It flies apart.
      {:else if excess > -1e-9}
        It bounces from wall to wall and never settles.
      {:else if oneWeight}
        {by[0] > 0 ? 'It settles without ever crossing the bottom.' : by[0] < 0 ? 'It jumps across the bottom every time, and still settles.' : 'One step, and it is there.'}
      {:else}
        It takes <strong>{arrived}</strong> steps to get to the ring.
      {/if}
    </p>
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
  .caption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 1rem; margin-bottom: 0.4rem; font-size: 0.9rem; color: var(--site-fg-muted); }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  .level {
    fill: var(--ink-sea);
    fill-opacity: 0.06;
    stroke: var(--ink-sea);
    stroke-opacity: 0.4;
    vector-effect: non-scaling-stroke;
  }

  .orange { color: var(--ink-orange-text); }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }

  .sliders { display: grid; gap: 0.25rem 1.5rem; font-variant-numeric: tabular-nums; }
  .sliders label { display: grid; grid-template-columns: 12.5rem 1fr; align-items: center; }
  @media (max-width: 30rem) {
    .sliders label { grid-template-columns: 1fr; }
  }

  .numbers {
    display: grid;
    grid-template-columns: auto repeat(6, 1fr);
    gap: 0.1rem clamp(0.3rem, 1.6vw, 0.5rem);
    max-width: 30rem;
    /* Six numbers as long as −13.45 have to fit on a phone. */
    font-size: clamp(0.75rem, 3.6vw, 1rem);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .numbers > :first-child, .numbers > :nth-child(8) { text-align: left; }
  .numbers span { color: var(--site-fg-muted); }
  b { font-weight: 600; }

  .goals { display: grid; gap: 0.4rem; margin: 0; padding: 0; list-style: none; }
  .goals li { display: flex; align-items: center; gap: 0.6rem; margin: 0; }
  .tick {
    display: grid;
    flex: none;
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

  .lanes {
    display: grid;
    grid-template-columns: auto 1fr 3.6rem;
    align-items: center;
    gap: 0.45rem 0.9rem;
    font-variant-numeric: tabular-nums;
  }
  .lanes p { grid-column: 1 / -1; }
  .lanes b { text-align: right; }
  .name { font-weight: 600; }
  .lane {
    position: relative;
    height: 12px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--ink-red) 22%, transparent);
  }
  /* From -1 to 1, on a lane that runs from -1.5 to 1.5. */
  .zone {
    position: absolute;
    inset: 0 calc(100% / 6);
    background: color-mix(in srgb, var(--ink-teal) 45%, var(--demo-card));
  }
  .dot {
    position: absolute;
    top: 50%;
    width: 18px;
    height: 18px;
    border: 2px solid var(--demo-card);
    border-radius: 50%;
    transform: translate(-50%, -50%);
  }
  .ticks { position: relative; grid-column: 2; height: 1.2rem; font-size: 0.875rem; color: var(--site-fg-muted); }
  .ticks span { position: absolute; transform: translateX(-50%); }

  .status { min-height: 3.4rem; }
  .status strong, dd { font-size: 1.25rem; font-weight: 700; font-variant-numeric: tabular-nums; }
  dl { display: grid; gap: 0.35rem; }
  dl div { display: flex; align-items: baseline; justify-content: space-between; gap: 0 1rem; }
  dt { display: flex; align-items: center; gap: 0.6rem; }
  dd { white-space: nowrap; }
  dt i { flex: none; width: 18px; height: 3px; border-radius: 2px; background: var(--ink-orange); }
  dt i.sea { background: var(--ink-sea); }
</style>
