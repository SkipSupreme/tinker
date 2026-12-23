<script lang="ts">
  import { untrack } from 'svelte';
  import { Coordinates, Line, Mafs, MovablePoint, Tex, Text, Vector, type Constraint, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { CHART, bothInChart, factor, fmt, fmtRow, inChart, labelSpot, tenths, type Segment } from './row-vectors';

  interface Props {
    /**
     * one      an arrow you can carry anywhere
     * add      two arrows, head to tail
     * combine  stretch two arrows until they reach a ring
     * span     every whole-number mix of two arrows
     */
    show?: 'one' | 'add' | 'combine' | 'span';
  }
  let { show = 'add' }: Props = $props();

  // Written in the markup, {u} would be the variable.
  const U = '\\mathbf{u}';
  const V = '\\mathbf{v}';

  const START: Record<typeof show, [Vec2, Vec2]> = {
    // For `one`, the second is where the arrow's tail is.
    one: [[2, 1], [0, 0]],
    add: [[3, 1], [-1, 1]],
    combine: [[1, 0.5], [-0.5, 0.5]],
    span: [[1, 0.5], [-0.5, 1]],
  };

  const [startU, startV] = untrack(() => START[show]);
  const u = $state({ x: startU[0], y: startU[1] });
  const v = $state({ x: startV[0], y: startV[1] });
  const uTip = $derived<Vec2>([u.x, u.y]);
  const vTip = $derived<Vec2>([v.x, v.y]);
  const sum = $derived<Vec2>([u.x + v.x, u.y + v.y]);

  /** one: where the dashed legs meet. */
  const corner = $derived<Vec2>([sum[0], v.y]);

  const besideU = bothInChart(() => uTip);
  const besideV = bothInChart(() => vTip);

  // combine: a of u, then b of v
  let a = $state(1);
  let b = $state(1);
  const afterU = $derived<Vec2>([a * u.x, a * u.y]);
  const mix = $derived<Vec2>([afterU[0] + b * v.x, afterU[1] + b * v.y]);

  const RINGS: Vec2[] = [[2.5, 0.5], [-1, -2], [0, 1.5]];
  let ring = $state(0);
  let reached = $state(false);
  let stage: HTMLDivElement;
  $effect(() => {
    if (show !== 'combine' || reached || mix[0] !== RINGS[ring][0] || mix[1] !== RINGS[ring][1]) return;
    reached = true;
    celebrateCorrect(stage);
  });
  function nextRing() {
    ring = (ring + 1) % RINGS.length;
    reached = false;
  }

  // span: halves, so a thumb can put v exactly on u's line.
  const halves: Constraint = (p) => {
    const [x, y] = inChart(p);
    return [Math.round(x * 2) / 2, Math.round(y * 2) / 2];
  };
  // With arrows in halves, no dot in the chart is more than 61 steps out along either one.
  const MIXES = Array.from({ length: 123 }, (_, i) => i - 61);
  // One path of tiny strokes with round ends draws them all cheaply. Safari ignores
  // non-scaling-stroke on a stroke of no length, so these have a little. On one line
  // thousands of mixes share a dot, and the Set draws each dot once.
  const dots = $derived(
    [...new Set(
      MIXES.flatMap((m) => MIXES.map((n) => [m * u.x + n * v.x, m * u.y + n * v.y]))
        .filter(([x, y]) => Math.abs(x) < 4 && Math.abs(y) < 3)
        .map(([x, y]) => `M${x} ${y}h.001`),
    )].join(''),
  );
  const reach = $derived.by(() => {
    if (Math.abs(u.x * v.y - u.y * v.x) > 1e-9) return 'The dots spread over the whole plane.';
    return u.x || u.y || v.x || v.y ? 'Every dot is on one line.' : 'Two arrows of no length. One dot.';
  });

  /** Everything a label has to keep clear of. */
  const lines = $derived.by((): Segment[] => {
    if (show === 'one') return [[vTip, corner], [corner, sum], [vTip, sum]];
    if (show === 'add') return [[[0, 0], uTip], [[0, 0], vTip], [[0, 0], sum], [uTip, sum], [vTip, sum]];
    if (show === 'combine') return [[[0, 0], uTip], [[0, 0], vTip], [[0, 0], afterU], [afterU, mix], [RINGS[ring], RINGS[ring]]];
    return [[[0, 0], uTip], [[0, 0], vTip]];
  });
  const uName = $derived(labelSpot(uTip, lines));
  const vName = $derived(labelSpot(vTip, [...lines, [uName, uName]]));
  const beside = (p: Vec2, q: Vec2) => labelSpot([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], lines, { reach: 0.36 });
</script>

{#snippet name(at: Vec2, latex: string, color: string)}
  <Text x={at[0]} y={at[1]} {latex} color="var(--ink-{color}-text)" size={18} />
{/snippet}

<div class="widget">
  <p class="try">
    {#if show === 'one'}
      Drag the tip. Then drag the tail. Which one changes the numbers?
    {:else if show === 'add'}
      Drag either dot. Can you make the sum come out as [0, 0]?
    {:else if show === 'combine'}
      Slide <Tex math="a" /> and <Tex math="b" /> until the red arrow ends in the ring.
    {:else}
      Each dot is a whole-number mix of the two arrows. Drag <Tex math={V} /> until they all line up.
    {/if}
  </p>

  <div class="stage" bind:this={stage}>
    <Mafs {...CHART} label="Arrows on a grid">
      <Coordinates.Cartesian />

      {#if show === 'one'}
        <Line.Segment point1={vTip} point2={corner} color="var(--ink-sea)" weight={1.5} svg={{ 'stroke-dasharray': '5 5' }} />
        <Line.Segment point1={corner} point2={sum} color="var(--ink-sea)" weight={1.5} svg={{ 'stroke-dasharray': '5 5' }} />
        <Vector tail={vTip} tip={sum} color="var(--ink-sea)" weight={3} />
        {#if u.x}{@render name(beside(vTip, corner), fmt(u.x), 'sea')}{/if}
        {#if u.y}{@render name(beside(corner, sum), fmt(u.y), 'sea')}{/if}
        <MovablePoint bind:x={() => v.x, (x) => (v.x = x)} bind:y={() => v.y, (y) => (v.y = y)} constrain={besideU} color="var(--ink-sea)" label="Tail of the arrow" />
        <MovablePoint
          bind:x={() => u.x + v.x, (x) => (u.x = tenths(x - v.x))}
          bind:y={() => u.y + v.y, (y) => (u.y = tenths(y - v.y))}
          constrain={inChart}
          color="var(--ink-sea)"
          label="Tip of the arrow"
        />
      {:else if show === 'add'}
        <Line.Segment point1={uTip} point2={sum} color="var(--ink-red)" weight={2} opacity={0.55} svg={{ 'stroke-dasharray': '6 5' }} />
        <Line.Segment point1={vTip} point2={sum} color="var(--ink-sea)" weight={2} opacity={0.55} svg={{ 'stroke-dasharray': '6 5' }} />
        <Vector tail={[0, 0]} tip={sum} color="var(--ink-teal)" weight={3.5} />
        <Vector tail={[0, 0]} tip={uTip} color="var(--ink-sea)" weight={3} />
        <Vector tail={[0, 0]} tip={vTip} color="var(--ink-red)" weight={3} />
        <MovablePoint bind:x={u.x} bind:y={u.y} constrain={besideV} color="var(--ink-sea)" label="Tip of u" />
        <MovablePoint bind:x={v.x} bind:y={v.y} constrain={besideU} color="var(--ink-red)" label="Tip of v" />
        {@render name(uName, U, 'sea')}
        {@render name(vName, V, 'red')}
        {#if sum[0] || sum[1]}{@render name(labelSpot(sum, lines, { half: 0.45 }), `${U}+${V}`, 'teal')}{/if}
      {:else if show === 'combine'}
        <circle cx={RINGS[ring][0]} cy={RINGS[ring][1]} r="0.17" class={['ring', { reached }]} />
        <Vector tail={[0, 0]} tip={uTip} color="var(--ink-sea)" weight={2} opacity={0.35} />
        <Vector tail={[0, 0]} tip={vTip} color="var(--ink-red)" weight={2} opacity={0.35} />
        <Vector tail={[0, 0]} tip={afterU} color="var(--ink-sea)" weight={3.5} />
        <Vector tail={afterU} tip={mix} color="var(--ink-red)" weight={3.5} />
        {#if a}{@render name(beside([0, 0], afterU), `a${U}`, 'sea')}{/if}
        {#if b}{@render name(beside(afterU, mix), `b${V}`, 'red')}{/if}
      {:else}
        <path d={dots} class="dots" />
        <Vector tail={[0, 0]} tip={uTip} color="var(--ink-sea)" weight={3} />
        <Vector tail={[0, 0]} tip={vTip} color="var(--ink-red)" weight={3} />
        <MovablePoint bind:x={u.x} bind:y={u.y} constrain={halves} step={0.5} color="var(--ink-sea)" label="Tip of u" />
        <MovablePoint bind:x={v.x} bind:y={v.y} constrain={halves} step={0.5} color="var(--ink-red)" label="Tip of v" />
        {@render name(uName, U, 'sea')}
        {@render name(vName, V, 'red')}
      {/if}
    </Mafs>
  </div>

  {#if show === 'one'}
    <p class="line"><Tex math={V} /> = <b class="sea">{fmtRow(uTip)}</b></p>
  {:else if show === 'add'}
    <div class="sum">
      <Tex math={U} /><b class="sea">[{fmt(u.x)},</b><b class="sea">{fmt(u.y)}]</b>
      <Tex math={`+\\ ${V}`} /><b class="red">[{fmt(v.x)},</b><b class="red">{fmt(v.y)}]</b>
      <span class="total"></span>
      <Tex math={`${U}+${V}`} /><b class="teal">[{fmt(sum[0])},</b><b class="teal">{fmt(sum[1])}]</b>
    </div>
  {:else if show === 'combine'}
    <div class="sliders">
      <label><span><Tex math="a" /> = {fmt(a)}</span><input type="range" min="-2" max="2" step="0.5" bind:value={a} aria-label="a, how much of u" /></label>
      <label><span><Tex math="b" /> = {fmt(b)}</span><input type="range" min="-2" max="2" step="0.5" bind:value={b} aria-label="b, how much of v" /></label>
    </div>
    <p class="line">
      {fmt(a)} × <b class="sea">{fmtRow(uTip)}</b> + {factor(b)} × <b class="red">{fmtRow(vTip)}</b> = <b>{fmtRow(mix, 2)}</b>
    </p>
    <p class="status" role="status">
      {#if reached}There it is. <button type="button" onclick={nextRing}>Move the ring</button>{:else}The ring is at {fmtRow(RINGS[ring])}.{/if}
    </p>
  {:else}
    <p class="status" role="status">{reach}</p>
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

  .ring {
    fill: transparent;
    stroke: var(--ink-teal);
    stroke-width: 3;
    vector-effect: non-scaling-stroke;
  }
  .ring.reached { fill: color-mix(in srgb, var(--ink-teal) 45%, transparent); }
  .dots {
    fill: none;
    stroke: var(--site-fg-muted);
    stroke-width: 5;
    stroke-linecap: round;
    vector-effect: non-scaling-stroke;
  }

  .line, .sum, .sliders {
    font-family: var(--font-mono);
    font-size: 1rem;
    font-variant-numeric: tabular-nums;
  }
  b { font-weight: 600; white-space: nowrap; }
  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }
  .teal { color: var(--ink-teal-text); }

  .sum {
    display: grid;
    grid-template-columns: repeat(3, auto);
    justify-content: start;
    justify-items: end;
    gap: 0.15rem 1.5rem;
  }
  .total {
    grid-column: 1 / -1;
    justify-self: stretch;
    border-top: 1.5px solid var(--site-fg-muted);
  }

  .sliders { display: grid; gap: 0.25rem 1.5rem; }
  .sliders label { display: grid; grid-template-columns: 5.5rem 1fr; align-items: center; }
  @media (min-width: 640px) {
    .sliders { grid-template-columns: 1fr 1fr; }
  }

  .status { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 1rem; min-height: 2.75rem; }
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
</style>
