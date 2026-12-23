<script lang="ts">
  /**
   * What ground looks like around one spot.
   *   zoom   the hill next to the flat sheet that touches it, closer and closer
   *   kinds  a bowl, a dome and a saddle, and a path across the middle to turn
   *   twist  a bowl that a mixed term slowly turns into a saddle
   */
  import { Tween } from 'svelte/motion';
  import { cubicOut } from 'svelte/easing';
  import { Line, Mafs, MovablePoint, Plot, Point, Tex, Text, type Vec2 } from 'svelte-mafs';
  import { prefersStillness } from '../../lib/celebrate';
  import { TAU, catchOn } from './angles';
  import { HILL, MAP, levelLine, multiples, riseAlong, sunAt, type Ground } from './height-map';
  import { clamp, fmt } from './row-vectors';

  interface Props {
    show?: 'zoom' | 'kinds' | 'twist';
  }
  const { show = 'kinds' }: Props = $props();

  // --- zoom, around (1, 0), where the height is 3 and the slopes are -2 and 1
  const CLOSEST = 5;
  let doublings = $state(0);
  const zoom = new Tween(1, { duration: 450, easing: cubicOut });
  function goTo(next: number) {
    doublings = next;
    void zoom.set(2 ** next, prefersStillness() ? { duration: 0 } : undefined);
  }
  /** The hill and the sheet, with a line at every 1/zoom of height, so there are always about as many on the map. */
  const hillLines = $derived(
    multiples(1, -17, Math.min(6, zoom.current - 1e-6)).map((n) => {
      const height = 3 + n / zoom.current;
      return { n, d: levelLine(HILL, height, 9, ([x, y]) => [(x - 1) * zoom.current, y * zoom.current]), sun: sunAt(height) };
    }),
  );
  const SHEET = multiples(1, -6, 6).map((n) => `M${(-2 - n) / 2} -2L${(2 - n) / 2} 2`).join('');
  /** The hill is h² − hk + 2k² below the sheet. On the map that is most at the lower right corner. */
  const [EDGE_X, EDGE_Y] = [MAP.viewBox.x[1], MAP.viewBox.y[0]];
  const worstMiss = (times: number) => (EDGE_X ** 2 - EDGE_X * EDGE_Y + 2 * EDGE_Y ** 2) / times ** 2;

  // --- kinds and twist: ground that is level at the origin, over a disc of radius 1
  type Kind = 'bowl' | 'dome' | 'saddle';
  /** `level` is how far up the picture to put the middle, so that a bowl has room above it and a dome below. */
  const KINDS: Record<Kind, { button: string; ground: Ground; level: number }> = {
    bowl: { button: 'Bowl', ground: { top: 0, xx: 1, xy: 0, yy: 1 }, level: 0.27 },
    dome: { button: 'Dome', ground: { top: 0, xx: -1, xy: 0, yy: -1 }, level: 0.73 },
    saddle: { button: 'Saddle', ground: { top: 0, xx: 1, xy: 0, yy: -1 }, level: 0.54 },
  };
  let kind = $state<Kind>('bowl');
  let twist = $state(0);
  const frame = $derived((height: number): Vec2 => [-KINDS[kind].level * height, (1 - KINDS[kind].level) * height]);
  const ground = $derived<Ground>(show === 'twist' ? { top: 0, xx: 1, xy: twist, yy: 1 } : KINDS[kind].ground);

  // Seen from the south, turned a little, and from above.
  const [TURN, TILT] = [0.5, 0.52];
  const tall = $derived(show === 'twist' ? 0.36 : 0.6);
  /** Where the spot r out in this direction is on screen, and how far it is from the eye. */
  function look(r: number, angle: number): { at: Vec2; away: number } {
    const [side, deep] = [r * Math.cos(angle - TURN), r * Math.sin(angle - TURN)];
    const up = tall * r * r * riseAlong(ground, angle);
    return { at: [side, deep * Math.sin(TILT) + up * Math.cos(TILT)], away: deep * Math.cos(TILT) - up * Math.sin(TILT) };
  }
  const [RINGS, SPOKES] = [5, 24];
  /** Patches of the surface, farthest first, so the near ones cover them. */
  const patches = $derived(
    Array.from({ length: RINGS * SPOKES }, (_, i) => {
      const [ring, spoke] = [Math.floor(i / SPOKES), i % SPOKES];
      const [r0, r1] = [ring / RINGS, (ring + 1) / RINGS];
      const [a0, a1] = [(spoke / SPOKES) * TAU, ((spoke + 1) / SPOKES) * TAU];
      const corners = [look(r0, a0), look(r1, a0), look(r1, a1), look(r0, a1)];
      const middle = ((r0 + r1) / 2) ** 2 * riseAlong(ground, (a0 + a1) / 2);
      return { i, d: `M${corners.map((c) => c.at.join(' ')).join('L')}Z`, away: corners.reduce((sum, c) => sum + c.away, 0), sun: clamp(10 + 8 * middle, 0, 18) };
    }).sort((a, b) => b.away - a.away),
  );
  const pathAlong = (angle: number) => Array.from({ length: 41 }, (_, k) => look((k - 20) / 20, angle).at).map((p) => p.join(' ')).join('L');
  /** The rim, in 3 degree pieces: which ones are above the middle and which below. */
  const rim = $derived.by(() => {
    const parts = { up: '', down: '' };
    for (let k = 0; k < 120; k++) {
      const rise = riseAlong(ground, ((k + 0.5) / 120) * TAU);
      if (Math.abs(rise) > 0.02) parts[rise > 0 ? 'up' : 'down'] += `M${look(1, (k / 120) * TAU).at.join(' ')}L${look(1, ((k + 1) / 120) * TAU).at.join(' ')}`;
    }
    return parts;
  });

  let angle = $state(TAU * 0.92);
  const STOPS = Array.from({ length: 9 }, (_, k) => (k * TAU) / 8);
  const bend = $derived(riseAlong(ground, angle));
  const end = $derived(look(1, angle).at);
  /** The spot on the rim nearest to the finger, looking no more than a quarter turn from here. */
  function follow([x, y]: Vec2): Vec2 {
    let [best, least] = [angle, Infinity];
    for (let k = -90; k <= 90; k++) {
      const to = angle + (k * TAU) / 360;
      const p = look(1, to).at;
      const off = Math.hypot(p[0] - x, p[1] - y);
      if (off < least - 1e-9) [best, least] = [to, off];
    }
    angle = catchOn(((best % TAU) + TAU) % TAU, STOPS, 0.05) % TAU;
    return look(1, angle).at;
  }

  const discriminant = $derived(4 - twist * twist);
  const verdict = $derived(Math.abs(discriminant) < 1e-9 ? "the test can't say" : discriminant > 0 ? 'a minimum' : 'a saddle');
</script>

{#snippet surface()}
  {#each patches as { i, d, sun } (i)}<path {d} class="patch" style:--sun="{sun}%" />{/each}
  {#if rim.up}<path d={rim.up} class="rim up" />{/if}
  {#if rim.down}<path d={rim.down} class="rim down" />{/if}
{/snippet}

{#snippet axisName(latex: string, [x, y]: Vec2)}<Text {x} {y} {latex} size={18} />{/snippet}

<div class="widget">
  <p class="try">
    {#if show === 'zoom'}
      Get closer to the dot. What happens to the hill's lines?
    {:else if show === 'kinds'}
      All three are level in the middle. Turn the path. Where is it a cup, and where is it a cap?
    {:else}
      Along <Tex math="x" /> and along <Tex math="y" /> this always bends up. Slide until there's a way down anyway. What does the number do right then?
    {/if}
  </p>

  {#if show === 'zoom'}
    <div class="stage">
      <Mafs {...MAP} label="Lines of equal height on the hill, and on a flat sheet that touches it at the dot">
        {#each hillLines as { n, d, sun } (n)}<path {d} class="hill" style:--sun="{sun}%" />{/each}
        <path d={SHEET} class="sheet" />
        <Point x={0} y={0} color="var(--site-fg)" />
      </Mafs>
    </div>
    <p class="key"><span><i class="hill-key"></i>the hill</span><span><i class="sheet-key"></i>a flat sheet that touches it at the dot</span></p>
    <div class="misses" aria-live="polite">
      <p><span>zoom</span><span>worst miss</span></p>
      {#each { length: CLOSEST + 1 }, k (k)}
        <p class={{ later: k > doublings }}><span>×{2 ** k}</span><strong>{fmt(worstMiss(2 ** k), k === 0 ? 1 : 2)}</strong></p>
      {/each}
    </div>
    <div class="chips">
      <button type="button" onclick={() => goTo(doublings + 1)} disabled={doublings === CLOSEST}>Twice as close</button>
      <button type="button" onclick={() => goTo(0)} disabled={doublings === 0}>Start over</button>
    </div>
  {:else if show === 'kinds'}
    <div class="chips" role="group" aria-label="Which ground">
      {#each Object.entries(KINDS) as [name, { button }] (name)}
        <button type="button" aria-pressed={kind === name} onclick={() => (kind = name as Kind)}>{button}</button>
      {/each}
    </div>
    <div class="pair">
      <div class="stage">
        <Mafs width={420} height={330} viewBox={{ x: [-1.25, 1.25], y: frame(1.964) }} label={`A ${KINDS[kind].button.toLowerCase()}, with a path across the middle`}>
          {@render surface()}
          <path d={`M${pathAlong(angle)}`} class="path edge" />
          <path d={`M${pathAlong(angle)}`} class="path" />
          <Point x={0} y={0} color="var(--site-fg)" />
          <MovablePoint x={end[0]} y={end[1]} constrain={follow} color="var(--ink-orange)" label="End of the path" />
        </Mafs>
      </div>
      <div class="stage side">
        <Mafs width={270} height={330} viewBox={{ x: [-1.15, 1.15], y: frame(2.5) }} preserveAspectRatio={false} label="The same path from the side">
          <Line.Segment point1={[-1.15, 0]} point2={[1.15, 0]} color="var(--mafs-line-color)" weight={1} svg={{ 'stroke-dasharray': '4 4' }} />
          <Plot.OfX y={(t) => bend * t * t} domain={[-1, 1]} color="var(--ink-orange)" weight={3.5} />
          <Point x={0} y={0} color="var(--site-fg)" />
        </Mafs>
      </div>
    </div>
    <p role="status">
      {#if Math.abs(bend) < 1e-9}
        This path <strong>stays level</strong>.
      {:else}
        From the side this path is <strong>{bend > 0 ? 'a cup' : 'a cap'}</strong>.
      {/if}
    </p>
  {:else}
    <div class="stage">
      <Mafs width={740} height={400} viewBox={{ x: [-1.85, 1.85], y: [-0.69, 1.31] }} label="Ground that is level in the middle, with its paths along x and along y">
        {@render surface()}
        <path d={`M${pathAlong(0)}M${pathAlong(TAU / 4)}`} class="axes" />
        {@render axisName('x', look(1.2, 0).at)}
        {@render axisName('y', look(1.2, TAU / 4).at)}
        <Point x={0} y={0} color="var(--site-fg)" />
      </Mafs>
    </div>
    <label>
      <span><Tex math="x^2 + y^2" /> {twist < 0 ? '−' : '+'} {fmt(Math.abs(twist))}<Tex math="\,xy" /></span>
      <input type="range" min="-3" max="3" step="0.1" bind:value={twist} aria-label="How much of x times y to mix in" />
    </label>
    <div class="test">
      <p><Tex math={'f_{xx}f_{yy} - f_{xy}^2'} /> = 2 × 2 − {twist < 0 ? `(${fmt(twist)})` : fmt(twist)}² = <strong>{fmt(discriminant, 2)}</strong></p>
      <p role="status">The middle is <strong class={discriminant < 0 ? 'red' : 'sea'}>{verdict}</strong></p>
    </div>
  {/if}
  {#if show !== 'zoom'}
    <p class="key"><span><i class="up-key"></i>higher than the middle</span><span><i class="down-key"></i>lower</span></p>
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
    font-variant-numeric: tabular-nums;
  }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }

  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  .stage path { fill: none; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
  .stage .patch {
    fill: color-mix(in srgb, var(--ink-sun) var(--sun), var(--demo-stage));
    stroke: color-mix(in srgb, var(--ink-sun-text) 45%, var(--demo-stage));
    stroke-width: 0.75;
  }
  .rim { stroke-width: 4; stroke-linecap: round; }
  .up { stroke: var(--ink-sea); }
  .down { stroke: var(--ink-red); }
  .path { stroke: var(--ink-orange); stroke-width: 3.5; }
  .edge { stroke: var(--demo-stage); stroke-width: 7; }
  .axes { stroke: var(--site-fg); stroke-width: 2; }
  .stage .hill {
    fill: color-mix(in srgb, var(--ink-sun) var(--sun), var(--demo-stage));
    stroke: var(--ink-sun-text);
    stroke-width: 1.75;
  }
  .sheet { stroke: var(--ink-teal); stroke-width: 2; stroke-dasharray: 7 5; }

  .pair { display: grid; gap: 0.75rem; }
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
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }
  button:disabled { border-color: var(--site-border); color: var(--site-fg-muted); cursor: default; }

  .key { display: flex; flex-wrap: wrap; gap: 0.2rem 1.25rem; font-size: 0.9rem; color: var(--site-fg-muted); }
  .key span { display: inline-flex; align-items: center; gap: 0.5rem; }
  .key i { width: 1.5rem; border-top: 3px solid; }
  .hill-key { color: var(--ink-sun-text); }
  .key .sheet-key { border-top-style: dashed; color: var(--ink-teal); }
  .up-key { color: var(--ink-sea); }
  .down-key { color: var(--ink-red); }

  .misses { display: grid; grid-template-columns: auto repeat(6, 1fr); font-size: 0.9rem; }
  .misses p { display: grid; gap: 0.3rem; text-align: right; }
  .misses p:first-child { text-align: left; color: var(--site-fg-muted); }
  .misses .later { visibility: hidden; }
  .misses strong { font-variant-numeric: tabular-nums; }

  label { display: grid; grid-template-columns: 11rem 1fr; align-items: center; gap: 0.5rem 1rem; }
  .test { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.4rem 1.5rem; }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }

  @media (min-width: 640px) {
    .pair { grid-template-columns: 420fr 270fr; }
  }
  @media (max-width: 639px) {
    .side :global(svg) { height: 150px; }
  }
  @media (max-width: 480px) {
    label { grid-template-columns: 1fr; }
    .misses { font-size: 0.8125rem; }
  }
  /* Six numbers are too many for one line on the smallest phones. */
  @media (max-width: 350px) {
    .misses { grid-template-columns: auto repeat(3, 1fr); row-gap: 0.5rem; }
    .misses p:nth-child(5) { grid-column: 2; }
  }
</style>
