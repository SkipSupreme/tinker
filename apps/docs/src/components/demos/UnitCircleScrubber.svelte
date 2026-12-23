<script lang="ts">
  /**
   * The unit circle, and a point that walks around it.
   *   walk         the rim it has covered, laid out straight on a ruler
   *   landmarks    it clicks into the 16 spots whose coordinates have exact names
   *   coordinates  how far across it is and how far up: cosine and sine
   *   identity     the same, with the two squares in a bar that is always full
   *   undo         the angle that arcsin, arccos, arctan and atan2 give back
   */
  import { untrack } from 'svelte';
  import { Circle, clamp, Line, Mafs, MovablePoint, Plot, Point, Polygon, Tex, Text, type Constraint, type Vec2 } from 'svelte-mafs';
  import { catchOn, follow, onCircle, piTex, roundSum, TAU } from './angles';
  import { fmt } from './row-vectors';

  type Show = 'walk' | 'landmarks' | 'coordinates' | 'identity' | 'undo';
  const { show = 'coordinates' }: { show?: Show } = $props();

  const START: Record<Show, number> = { walk: 1, landmarks: (2 * Math.PI) / 3, coordinates: 0.9, identity: 2.2, undo: 2.5 };
  let theta = $state(untrack(() => START[show]));
  const [x, y] = $derived(onCircle(theta));

  // --- walk. The ruler has the scale of the circle, so both strings are the same length on screen.
  const HUB: Vec2 = [Math.PI, 1.62];
  const fromHub = ([px, py]: Vec2): Vec2 => [HUB[0] + px, HUB[1] + py];
  const slice = $derived([HUB, ...Array.from({ length: 61 }, (_, i) => fromHub(onCircle((theta * i) / 60)))]);
  const walkTo = (angle: number) => (theta = catchOn(angle, [0, 1, 2, 3, 4, 5, 6, TAU], 0.025));
  const alongRim: Constraint = ([px, py]) => {
    walkTo(follow(theta, [px - HUB[0], py - HUB[1]]));
    return fromHub(onCircle(theta));
  };
  const alongRuler: Constraint = ([px]) => {
    walkTo(clamp(px, 0, TAU));
    return [theta, 0];
  };

  // --- landmarks
  /** Every multiple of 30° and of 45°. The start is in here twice, as 0 and as 2π. */
  const LANDMARKS = Array.from({ length: 25 }, (_, n) => n)
    .filter((n) => n % 2 === 0 || n % 3 === 0)
    .map((n) => (n * Math.PI) / 12);
  const NAMES: [number, string][] = [
    [0, '0'],
    [1 / 2, '\\tfrac{1}{2}'],
    [Math.sqrt(2) / 2, '\\tfrac{\\sqrt{2}}{2}'],
    [Math.sqrt(3) / 2, '\\tfrac{\\sqrt{3}}{2}'],
    [1, '1'],
  ];
  function exact(v: number): string {
    const [, name] = NAMES.find(([size]) => Math.abs(Math.abs(v) - size) < 1e-9)!;
    return v < -1e-9 ? `-${name}` : name;
  }

  // --- undo
  type Undo = 'arcsin' | 'arccos' | 'arctan' | 'atan2';
  /** The part of the circle each one answers from. */
  const REACH: Record<Undo, Vec2> = {
    arcsin: [-Math.PI / 2, Math.PI / 2],
    arccos: [0, Math.PI],
    arctan: [-Math.PI / 2, Math.PI / 2],
    atan2: [-Math.PI, Math.PI],
  };
  let undo = $state<Undo>('arcsin');
  /** Straight up and straight down have no slope to give to arctan. */
  const slope = $derived(Math.abs(x) < 1e-9 ? null : y / x);
  const answer = $derived.by(() => {
    if (undo === 'arcsin') return Math.asin(y);
    if (undo === 'arccos') return Math.acos(x);
    if (undo === 'arctan') return slope === null ? null : Math.atan(slope);
    return Math.atan2(y, x);
  });
  const isBack = $derived(answer !== null && Math.abs(answer - theta) < 1e-6);
  /** The line through every point that has the same sine, cosine or tangent. */
  const twins = $derived.by((): [Vec2, Vec2] | null => {
    if (undo === 'arcsin') return [[-Math.sqrt(1 - y * y), y], [Math.sqrt(1 - y * y), y]];
    if (undo === 'arccos') return [[x, -Math.sqrt(1 - x * x)], [x, Math.sqrt(1 - x * x)]];
    return undo === 'arctan' ? [[-x, -y], [x, y]] : null;
  });

  // --- every view but walk
  const EIGHTHS = [-3, -2, -1, 0, 1, 2, 3, 4].map((n) => (n * Math.PI) / 4);
  const around: Constraint = (p) => {
    if (show === 'landmarks') {
      const free = follow(theta, p);
      theta = LANDMARKS.reduce((best, a) => (Math.abs(a - free) < Math.abs(best - free) ? a : best));
    } else if (show === 'undo') {
      // Counted from -π to π, the way atan2 does it. Both ends are the same spot.
      const free = Math.atan2(p[1], p[0]);
      theta = free < 0.03 - Math.PI ? Math.PI : catchOn(free, EIGHTHS, 0.03);
    } else {
      theta = catchOn(follow(theta, p), [0, Math.PI / 2, Math.PI, 1.5 * Math.PI, TAU], 0.025);
    }
    return onCircle(theta);
  };
  const squares = $derived(roundSum(x * x, y * y));
</script>

{#snippet key(kind: string, name: string)}
  <dt class={kind}><i></i>{name}</dt>
{/snippet}

{#snippet landmark(v: number)}
  <dd><Tex math={exact(v)} /> {#if Math.abs(v % 1) > 1e-9}<span>= {fmt(v, 3)}</span>{/if}</dd>
{/snippet}

<div class="widget">
  <p class="try">
    {#if show === 'walk'}
      Drag the point around the circle. The string it leaves on the rim is laid out straight on the ruler.
    {:else if show === 'landmarks'}
      The point clicks into 16 spots. Ignore the minus signs. How many different numbers turn up?
    {:else if show === 'coordinates'}
      Drag the point. Where is the blue number 0? Where is the red one?
    {:else if show === 'identity'}
      Drag the point and try to make the bar any longer or shorter.
    {:else}
      Drag the point. When does {undo} give your own angle back?
    {/if}
  </p>

  {#if show === 'walk'}
    <div class="stage">
      <Mafs width={692} height={360} viewBox={{ x: [-0.32, 6.6], y: [-0.72, 2.88] }} label="A circle above a ruler. The part of the rim that has been walked is laid out along the ruler.">
        <Line.Segment point1={[0, 0]} point2={[6.5, 0]} color="var(--mafs-line-color)" weight={1.5} />
        {#each [0, 1, 2, 3, 4, 5, 6] as n (n)}
          <Line.Segment point1={[n, 0]} point2={[n, -0.13]} color="var(--mafs-line-color)" weight={1.5} />
          <Text x={n} y={-0.5} latex={String(n)} size={15} />
        {/each}
        <Polygon points={slice} weight={0} fillColor="var(--ink-sun)" fillOpacity={0.22} />
        <Circle center={HUB} radius={1} color="var(--site-fg-muted)" weight={1.5} />
        <Line.Segment point1={HUB} point2={[HUB[0] + 1, HUB[1]]} color="var(--site-fg)" weight={2} />
        <Line.Segment point1={HUB} point2={fromHub([x, y])} color="var(--site-fg)" weight={2} />
        <Text x={HUB[0] + 0.5} y={HUB[1] - 0.25} latex="1" size={15} />
        <Plot.Parametric xy={(t) => fromHub(onCircle(t))} t={[0, theta]} color="var(--ink-orange)" weight={6} />
        <Line.Segment point1={[0, 0]} point2={[theta, 0]} color="var(--ink-orange)" weight={6} />
        <MovablePoint x={HUB[0] + x} y={HUB[1] + y} constrain={alongRim} color="var(--ink-orange)" label="Point on the circle" />
        <MovablePoint x={theta} y={0} constrain={alongRuler} color="var(--ink-orange)" label="End of the string on the ruler" />
      </Mafs>
    </div>
    <p class="status" role="status">
      The string is <strong>{fmt(theta, 2)}</strong> long.
      {#if theta === 1}That's the radius, bent around the rim.{:else if theta === TAU}That's all the way around.{/if}
    </p>
  {:else}
    <div class="body">
      <div class="stage">
        <Mafs width={400} height={325} viewBox={{ x: [-1.6, 1.6], y: [-1.3, 1.3] }} label="A point on the unit circle">
          <Line.Segment point1={[-1.5, 0]} point2={[1.5, 0]} color="var(--mafs-line-color)" weight={1} />
          <Line.Segment point1={[0, -1.25]} point2={[0, 1.25]} color="var(--mafs-line-color)" weight={1} />
          <Text x={1.25} y={-0.14} latex="1" size={14} />
          <Text x={-1.27} y={-0.14} latex="-1" size={14} />
          <Circle center={[0, 0]} radius={1} color="var(--site-fg-muted)" weight={1.5} />

          {#if show === 'undo'}
            <Plot.Parametric xy={(t) => onCircle(t, 1.09)} t={REACH[undo]} color="var(--ink-teal)" weight={4} />
            {#if twins}
              <Line.Segment point1={twins[0]} point2={twins[1]} color="var(--site-fg-muted)" weight={1.5} svg={{ 'stroke-dasharray': '5 5' }} />
            {/if}
            <Plot.Parametric xy={(t) => onCircle(t, 0.32)} t={[0, theta]} color="var(--ink-orange)" weight={2.5} />
            <Line.Segment point1={[0, 0]} point2={[x, y]} color="var(--ink-orange)" weight={2.5} />
            {#if answer !== null}
              <Plot.Parametric xy={(t) => onCircle(t, 0.22)} t={[0, answer]} color="var(--ink-teal)" weight={2.5} />
              <Line.Segment point1={[0, 0]} point2={onCircle(answer)} color="var(--ink-teal)" weight={2.5} />
              <Point x={Math.cos(answer)} y={Math.sin(answer)} color="var(--ink-teal)" />
            {/if}
          {:else}
            <Polygon points={[[0, 0], [x, 0], [x, y]]} weight={0} fillColor="var(--ink-sun)" fillOpacity={0.22} />
            <Line.Segment point1={[0, 0]} point2={[x, y]} color="var(--site-fg)" weight={2} />
            <Plot.Parametric xy={(t) => onCircle(t)} t={[0, theta]} color="var(--ink-orange)" weight={4} />
            <Line.Segment point1={[0, 0]} point2={[x, 0]} color="var(--ink-sea)" weight={5} />
            <Line.Segment point1={[x, 0]} point2={[x, y]} color="var(--ink-red)" weight={5} />
            {#if show === 'landmarks'}
              {#each LANDMARKS as a (a)}
                <Point x={Math.cos(a)} y={Math.sin(a)} color="var(--site-fg-muted)" />
              {/each}
            {/if}
          {/if}
          <!-- A step of 0.5 gets an arrow key from one landmark to the next. -->
          <MovablePoint {x} {y} constrain={around} step={show === 'landmarks' ? 0.5 : 0.1} color="var(--ink-orange)" label="Point on the circle" />
        </Mafs>
      </div>

      {#if show === 'undo'}
        <div class="side">
          <div class="chips">
            {#each Object.keys(REACH) as name (name)}
              <button type="button" aria-pressed={undo === name} onclick={() => (undo = name as Undo)}>{name}</button>
            {/each}
          </div>
          <dl>
            {@render key('orange', 'your angle')}
            <dd>{fmt(theta, 2)}</dd>
            {#if undo === 'atan2'}
              <dt>up, across</dt>
              <dd>{fmt(y, 2)}, {fmt(x, 2)}</dd>
            {:else}
              <dt>its {undo === 'arcsin' ? 'sine' : undo === 'arccos' ? 'cosine' : 'tangent'}</dt>
              <dd>{#if undo === 'arcsin'}{fmt(y, 2)}{:else if undo === 'arccos'}{fmt(x, 2)}{:else if slope === null}none{:else}{fmt(slope, 2)}{/if}</dd>
            {/if}
            {@render key('teal', `${undo} says`)}
            <dd>{answer === null ? 'nothing' : fmt(answer, 2)}</dd>
          </dl>
          <p class="verdict" role="status">
            {#if answer === null}
              Straight up or down there's no slope, so arctan has nothing to go on.
            {:else if isBack}
              That's your angle.
            {:else if undo === 'arcsin'}
              That's the other point at this height.
            {:else if undo === 'arccos'}
              That's the other point this far across.
            {:else}
              That's the point straight across the circle.
            {/if}
          </p>
        </div>
      {:else}
        <dl class={['side', { exact: show === 'landmarks' }]}>
          {#if show === 'landmarks'}
            {@render key('orange', 'angle')}
            <dd><Tex math={piTex(theta)} /> <span>= {Math.round((theta * 180) / Math.PI)}°</span></dd>
            {@render key('sea', 'across')}
            {@render landmark(x)}
            {@render key('red', 'up')}
            {@render landmark(y)}
          {:else}
            {@render key('orange', 'angle')}
            <dd>{fmt(theta, 2)}</dd>
            {@render key('sea', show === 'identity' ? 'cosine' : 'across')}
            <dd>{fmt(x, show === 'identity' ? 3 : 2)}</dd>
            {@render key('red', show === 'identity' ? 'sine' : 'up')}
            <dd>{fmt(y, show === 'identity' ? 3 : 2)}</dd>
          {/if}
        </dl>
      {/if}
    </div>
    {#if show === 'identity'}
      <div class="squares">
        <span class="bar"><i class="sea" style:width="{100 * x * x}%"></i><i class="red" style:width="{100 * y * y}%"></i></span>
        <span class="sea">cosine × cosine = <strong>{fmt(squares[0], 2)}</strong></span>
        <span class="sum">together <strong>{fmt(squares[2], 2)}</strong></span>
        <span class="red">sine × sine = <strong>{fmt(squares[1], 2)}</strong></span>
      </div>
    {/if}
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

  .status { min-height: 1.75rem; font-variant-numeric: tabular-nums; }
  .status strong { font-size: 1.25rem; }

  .body { display: grid; gap: 0.9rem 1.75rem; }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    align-items: baseline;
    gap: 0.45rem 1.25rem;
  }
  dt { color: var(--site-fg-muted); white-space: nowrap; }
  dt i {
    display: inline-block;
    width: 14px;
    height: 4px;
    margin-right: 0.5rem;
    border-radius: 2px;
    background: currentColor;
    vertical-align: middle;
  }
  dd { font-size: 1.25rem; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .exact dd { font-size: 1.6rem; }
  .exact dd span { font-size: 1rem; font-weight: 400; color: var(--site-fg-muted); }
  .orange { color: var(--ink-orange-text); }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }
  .teal { color: var(--ink-teal-text); }

  .chips { display: grid; grid-template-columns: 1fr 1fr; gap: 0.4rem; margin-bottom: 0.9rem; }
  button {
    padding: 0.35rem 0.7rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  button:hover { border-color: var(--river); }
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }
  .verdict { min-height: 4.8em; margin-top: 0.75rem; line-height: 1.6; }

  .squares { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.4rem 1.5rem; font-variant-numeric: tabular-nums; }
  .squares strong { font-size: 1.25rem; }
  .sum { order: 1; }
  .bar {
    display: flex;
    flex: 1 0 100%;
    height: 22px;
    overflow: hidden;
    border-radius: var(--radius-sm);
    background: var(--demo-stage);
  }
  .bar .sea { background: var(--ink-sea); }
  .bar .red { background: var(--ink-red); }

  @media (min-width: 640px) {
    .body { grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); align-items: center; }
    .sum { order: 0; }
  }
</style>
