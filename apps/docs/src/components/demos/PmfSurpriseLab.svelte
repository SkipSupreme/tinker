<script lang="ts">
  /**
   * How surprised to be.
   *   one      drag a chance along a curve, and count the heads in a row that are just as unlikely
   *   average  four kinds of weather, each as wide as its chance and as tall as its surprise
   */
  import { Line, Mafs, MovablePoint, Plot, Polygon, Text, type Constraint, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { tidy } from './algebra';
  import { clamp } from './row-vectors';
  import { cutsFor, entropy, FINEST, moveCut, pieces, spread, surprise } from './surprise';

  const { show = 'average' }: { show?: 'one' | 'average' } = $props();

  let stage: HTMLDivElement;
  /** 0 while the lesson step it sits in is hidden. */
  let stageWidth = $state(640);
  const width = $derived(stageWidth || 640);
  // Both charts run from 0 to 1 across, with this many pixels to spare on each side.
  const LEFT = 44;
  const RIGHT = 20;
  const across = $derived(width - LEFT - RIGHT);
  const x = $derived<Vec2>([-LEFT / across, 1 + RIGHT / across]);

  // --- one
  const MOST = 7;
  /** Pixels to a bit, and to a head in a row. */
  const STEP = 36;
  const ROOM = 78;
  let heads = $state(1);
  const chance = $derived(2 ** -heads);
  const WHOLE = Array.from({ length: MOST + 1 }, (_, i) => i);

  /** How far apart two spots on the curve are on screen, or a spot and a pointer. */
  const apart = ([ax, ay]: Vec2, [bx, by]: Vec2): number => Math.hypot((ax - bx) * across, (ay - by) * STEP);
  const spot = (n: number): Vec2 => [2 ** -n, n];

  /**
   * An arrow key changes one of the two numbers, and the dot follows that one.
   * A pointer changes both, so the dot goes to the nearest spot on the curve,
   * and catches on a whole number of heads.
   */
  const onCurve: Constraint = (to) => {
    let at = to[0] === chance ? to[1] : surprise(to[0]);
    if (to[0] !== chance && to[1] !== heads) {
      at = 0;
      for (let i = 0; i <= MOST * 200; i++) if (apart(spot(i / 200), to) < apart(spot(at), to)) at = i / 200;
      if (apart(spot(Math.round(at)), spot(at)) < 7) at = Math.round(at);
    }
    return spot(Math.round(1000 * clamp(at, 0, MOST)) / 1000);
  };

  // --- average. Up is in pixels.
  const WEATHER = ['sun', 'cloud', 'rain', 'snow'];
  const START = cutsFor([1 / 2, 1 / 4, 1 / 8, 1 / 8]);
  const BIT = 44;
  const TOP = 6 * BIT;
  let cuts = $state(START);
  const chances = $derived(pieces(cuts));
  const average = $derived(entropy(chances));
  const middles = $derived(chances.map((p, i) => (cuts[i] ?? FINEST) / FINEST - p / 2));
  /** Where the names go: under the middle of the block, unless that's too close to the next one. */
  const names = $derived(spread(middles, 46 / across, 16 / across, 1 - 12 / across));
  const heights = $derived(chances.map((p) => Math.min(surprise(p) * BIT, TOP - 14)));
  const level = $derived(average * BIT);
  /** A number sits on its block, or on the average line when that's about to run through it. */
  const above = (height: number): number => (level > height && level - height < 24 ? level : height) + 13;
  const said = $derived(average === 0 ? '0' : average.toFixed(2));
  const isMoved = $derived(cuts.some((cut, i) => cut !== START[i]));

  const GOALS = [
    { says: 'as high as it goes', met: () => cuts.every((cut, i) => cut === (FINEST / 4) * (i + 1)) },
    { says: 'all the way to 0', met: () => average === 0 },
  ];
  let done = $state([false, false]);
  $effect(() => {
    const at = GOALS.findIndex((goal, i) => !done[i] && goal.met());
    if (show !== 'average' || at === -1) return;
    done[at] = true;
    celebrateCorrect(stage);
  });
</script>

<div class="widget">
  <p class="try">
    {#if show === 'one'}
      Something just happened. Drag the dot to say how likely it was. How surprised should you be?
    {:else}
      Drag the dots to change the forecast. How high can you get the average surprise? How low?
    {/if}
  </p>

  <div class="stage" bind:this={stage} bind:clientWidth={stageWidth} style:--tall="{show === 'one' ? STEP * MOST + ROOM : TOP + 76}px">
    {#if show === 'one'}
      <Mafs {width} height={STEP * MOST + ROOM} viewBox={{ x, y: [-40 / STEP, MOST + (ROOM - 40) / STEP] }} preserveAspectRatio={false} label="Surprise against chance">
        {#each WHOLE as n (n)}
          <Line.Segment point1={[0, n]} point2={[1, n]} color="var(--mafs-grid-color)" weight={1} />
          <Text x={-16 / across} y={n} latex={String(n)} color="var(--site-fg-muted)" />
        {/each}
        {#each [0, 0.25, 0.5, 0.75, 1] as p (p)}
          <Text x={p} y={-18 / STEP} latex={String(p)} color="var(--site-fg-muted)" />
        {/each}
        <Line.Segment point1={[0, 0]} point2={[1, 0]} color="var(--mafs-fg)" weight={1} />
        <Line.Segment point1={[0, 0]} point2={[0, MOST]} color="var(--mafs-fg)" weight={1} />
        <Plot.OfX y={(p) => -Math.log2(p)} domain={[2 ** -MOST, 1]} color="var(--ink-sea)" weight={3} />
        <Line.Segment point1={[0, heads]} point2={[chance, heads]} color="var(--ink-sea)" weight={1.5} svg={{ 'stroke-dasharray': '4 4' }} />
        <Line.Segment point1={[chance, 0]} point2={[chance, heads]} color="var(--ink-sea)" weight={1.5} svg={{ 'stroke-dasharray': '4 4' }} />
        <MovablePoint bind:x={() => chance, () => {}} bind:y={() => heads, (y) => (heads = y)} color="var(--ink-orange)" constrain={onCurve} label="The chance it had" />
      </Mafs>
      <span class="axis up">heads in a row</span>
    {:else}
      <Mafs {width} height={TOP + 76} viewBox={{ x, y: [-60, TOP + 16] }} preserveAspectRatio={false} label="Four blocks, as wide as the chance of each kind of weather and as tall as its surprise">
        <!-- The same area as the blocks, melted down. -->
        <Polygon points={[[0, 0], [1, 0], [1, level], [0, level]]} weight={0} fillColor="var(--ink-teal)" fillOpacity={0.2} />
        {#each chances as p, i (WEATHER[i])}
          {#if p > 0}
            {@const from = (cuts[i] ?? FINEST) / FINEST - p}
            <Polygon points={[[from, 0], [from + p, 0], [from + p, heights[i]], [from, heights[i]]]} color="var(--demo-stage)" weight={1.5} fillColor="var(--ink-sea)" fillOpacity={0.85} />
          {/if}
          <Text x={names[i]} y={p > 0 ? above(heights[i]) : TOP} latex={p > 0 ? tidy(surprise(p)) : '\\infty'} size={14} color="var(--ink-sea-text)" />
        {/each}
        {#each [0, 1, 2, 3, 4, 5] as n (n)}
          <!-- The tag for the average sits here too, and gets the room it needs. -->
          {#if Math.abs(n * BIT - level) > 16}
            <Text x={-14 / across} y={n * BIT} latex={String(n)} color="var(--site-fg-muted)" />
          {/if}
        {/each}
        <Line.Segment point1={[0, 0]} point2={[1, 0]} color="var(--mafs-fg)" weight={1} />
        <Line.Segment point1={[0, level]} point2={[1, level]} color="var(--ink-teal)" weight={3} />
        <Text x={-22 / across} y={level} latex={`\\mathbf{${said}}`} size={14} color="var(--ink-teal-text)" />
        {#each cuts as cut, i (i)}
          <MovablePoint
            bind:x={() => cut / FINEST, (to) => (cuts = moveCut(cuts, i, to))}
            y={0}
            color="var(--ink-sea)"
            step={1 / FINEST}
            constrain={([to]) => [clamp(Math.round(to * FINEST) / FINEST, 0, 1), 0]}
            label="Where {WEATHER[i]} ends and {WEATHER[i + 1]} begins"
          />
        {/each}
      </Mafs>
      <span class="axis up">bits</span>
      <div class="names" aria-hidden="true">
        {#each WEATHER as name, i (name)}
          <span style:left="{LEFT + names[i] * across}px">{name}<small>{tidy(chances[i], 3)}</small></span>
        {/each}
      </div>
    {/if}
  </div>

  {#if show === 'one'}
    <div class="coins" aria-hidden="true">
      {#each { length: MOST }, i (i)}
        <i style:--full="{100 * Math.min(1, Math.max(0, heads - i))}%"></i>
      {/each}
    </div>
    <p class="says" role="status">
      It had a chance of <span class="number">{tidy(chance, 3)}</span>.
      {#if heads === 0}That's no surprise at all.
      {:else if heads === 1}That's as surprising as one coin landing heads.
      {:else if Number.isInteger(heads)}That's as surprising as {heads} heads in a row.
      {:else}That's somewhere between {Math.floor(heads)} and {Math.ceil(heads)} heads in a row.{/if}
    </p>
  {:else}
    <div class="bottom">
      <p class="says" role="status">Your average surprise is <strong>{said} bits</strong>.</p>
      <button type="button" class="button quiet" disabled={!isMoved} onclick={() => (cuts = START)}>Start over</button>
    </div>
    <ul class="goals">
      {#each GOALS as goal, i (goal.says)}
        <li class={{ met: done[i] }}><span class="tick" aria-hidden="true">{done[i] ? '✓' : ''}</span>{goal.says}<span class="sr-only">{done[i] ? ', done' : ', not yet'}</span></li>
      {/each}
    </ul>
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
  .widget > * { min-width: 0; }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .stage {
    position: relative;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: var(--tall); }
  .axis {
    position: absolute;
    font-size: 0.8125rem;
    color: var(--site-fg-muted);
  }
  .up { top: 0; left: 0.35rem; }
  .names span {
    position: absolute;
    bottom: 0.2rem;
    display: grid;
    justify-items: center;
    font-size: 0.875rem;
    line-height: 1.25;
    transform: translateX(-50%);
  }
  .names small { font-size: 0.8125rem; color: var(--site-fg-muted); font-variant-numeric: tabular-nums; }

  .coins { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.5rem; }
  .coins i {
    width: 2.1rem;
    height: 2.1rem;
    border: 2px solid color-mix(in srgb, var(--ink-sun-text) 55%, transparent);
    border-radius: 50%;
    background: linear-gradient(90deg, var(--ink-sun) var(--full), transparent var(--full));
  }
  .number, .says strong { font-variant-numeric: tabular-nums; }
  .bottom { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 1.5rem; }
  .bottom strong { color: var(--ink-teal-text); }
  .goals { display: flex; flex-wrap: wrap; gap: 0.4rem 1.5rem; margin: 0; padding: 0; list-style: none; }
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
</style>
