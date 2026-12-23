<script lang="ts">
  /**
   * One neuron and the four inputs of a logic gate. The learner carries its line
   * and turns it, and the three numbers w1, w2 and b follow.
   */
  import { untrack } from 'svelte';
  import { Coordinates, Line, Mafs, MovablePoint, Polygon, Tex, Text, Vector, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { factor, fmt, fmtRow } from './row-vectors';
  import { CORNERS, GATES, PLANE, PLANE_CORNERS, biasOf, carry, clip, hundredths, nameSpot, turn, zAt, type Neuron } from './neurons';

  type Gate = keyof typeof GATES;
  interface Props {
    gate?: Gate;
    /**
     * drag     get all four dots right
     * sums     the same, with the sum behind each answer
     * no-bias  the line is nailed to the origin
     * learn    the neuron fixes its own mistakes, one at a time
     * totals   why no line does XOR: two totals that never differ
     */
    show?: 'drag' | 'sums' | 'no-bias' | 'learn' | 'totals';
  }
  let { gate: firstGate = 'AND', show = 'drag' }: Props = $props();

  const STARTS: Record<NonNullable<Props['show']>, Neuron> = {
    drag: { tail: [0.5, 0.5], w: [0.9, 0] },
    sums: { tail: [-0.2, 0.6], w: [0.5, -0.6] },
    'no-bias': { tail: [0, 0], w: [0.9, 0.5] },
    learn: fromNumbers([0.4, 1.4], 0.5),
    totals: { tail: [0.3, 0.4], w: [0.9, 0.1] },
  };

  let gate = $state(untrack(() => firstGate));
  let neuron = $state.raw(untrack(() => STARTS[show]));
  const b = $derived(biasOf(neuron));
  const tip = $derived<Vec2>([neuron.tail[0] + neuron.w[0], neuron.tail[1] + neuron.w[1]]);

  const dots = $derived(
    CORNERS.map((at, i) => {
      const z = zAt(neuron, at);
      const says = z >= 0 ? 1 : 0;
      return { at, z, says, wants: GATES[gate][i], right: says === GATES[gate][i] };
    }),
  );
  const right = $derived(dots.filter((d) => d.right).length);

  const tenth = (v: number) => Math.round(v * 10) / 10;
  const moveTail = ([x, y]: Vec2) => (neuron = { ...neuron, tail: [x, y] });
  const moveTip = ([x, y]: Vec2) => (neuron = { ...neuron, w: [tenth(x - neuron.tail[0]), tenth(y - neuron.tail[1])] });
  const besideTip = carry(() => neuron.w);
  const besideTail = turn(() => neuron);

  let best = $state(0);
  let solved = $state(false);
  let stage: HTMLDivElement;
  $effect(() => {
    best = Math.max(untrack(() => best), right);
    if (right < 4 || show === 'learn' || untrack(() => solved)) return;
    solved = true;
    celebrateCorrect(stage);
  });

  // learn
  /** Which neuron has these three numbers. Its arrow stands on the spot of the line nearest the four dots. */
  function fromNumbers(w: Vec2, bias: number): Neuron {
    const back = (w[0] * 0.5 + w[1] * 0.5 + bias) / (w[0] ** 2 + w[1] ** 2);
    return { w, tail: [0.5 - back * w[0], 0.5 - back * w[1]] };
  }
  const STEP = 0.5;
  let before = $state.raw<Neuron | null>(null);
  let fixed = $state.raw<(typeof dots)[number] | null>(null);
  let fixes = $state(0);
  let next = 0;
  /** Rosenblatt's rule: add the input when it should have said 1, take it away when it should have said 0. */
  function fixOne() {
    const at = [0, 1, 2, 3].map((k) => (next + k) % 4).find((k) => !dots[k].right);
    if (at === undefined) return;
    fixed = dots[at];
    before = neuron;
    const by = STEP * (fixed.wants - fixed.says);
    neuron = fromNumbers([tenth(neuron.w[0] + by * fixed.at[0]), tenth(neuron.w[1] + by * fixed.at[1])], hundredths(b + by));
    next = at + 1;
    fixes += 1;
  }
  function startOver(g: Gate = gate) {
    gate = g;
    neuron = STARTS.learn;
    before = fixed = null;
    fixes = next = 0;
  }

  // totals
  const ones = $derived([dots[1].z, dots[2].z]);
  const zeros = $derived([dots[0].z, dots[3].z]);

  const exact = ({ tail, w }: Neuron) => ([x, y]: Vec2) => w[0] * (x - tail[0]) + w[1] * (y - tail[1]);
  const saysOne = $derived(clip(PLANE_CORNERS, exact(neuron)));
  const saysZero = $derived(clip(PLANE_CORNERS, (p) => -exact(neuron)(p)));
  const along = ({ tail, w }: Neuron): Vec2 => [tail[0] - w[1], tail[1] + w[0]];
  const name = $derived(nameSpot(neuron));

  const ask = $derived(
    {
      drag: gate === 'XOR' ? 'Same line, new answers. How many can you get right?' : 'Each dot shows the answer it should get. Drag the line and the tip of the arrow until all four do.',
      sums: `Now it has to do ${gate}. Watch the four sums while you drag.`,
      'no-bias': 'This one has no b, so its line is stuck at the corner. How many can you get right?',
      learn: 'This time the neuron moves its own line. Press the button until there is nothing left to fix.',
      totals: 'Drag the line anywhere. Can you make the two totals different?',
    }[show],
  );
</script>

{#snippet dot(at: Vec2, wants: number, isRight: boolean)}
  {#if !isRight && show !== 'totals'}<circle cx={at[0]} cy={at[1]} r="0.2" class="wrong" />{/if}
  <circle cx={at[0]} cy={at[1]} r="0.125" fill={wants ? 'var(--ink-sea-text)' : 'var(--ink-red-text)'} />
  <Text x={at[0]} y={at[1]} latex={String(wants)} size={17} color="var(--on-ink)" />
{/snippet}

<div class="widget">
  <p class="try">{ask}</p>

  {#if show === 'learn'}
    <div class="chips" role="group" aria-label="What it should learn">
      {#each Object.keys(GATES) as Gate[] as g (g)}
        <button type="button" aria-pressed={gate === g} onclick={() => startOver(g)}>{g}</button>
      {/each}
    </div>
  {/if}

  <div class="stage" bind:this={stage}>
    <Mafs width={738} height={486} viewBox={PLANE} label="The four inputs, and the line where the neuron changes its answer">
      <Polygon points={saysOne} color="none" fillColor="var(--ink-sea)" fillOpacity={0.16} />
      <Polygon points={saysZero} color="none" fillColor="var(--ink-red)" fillOpacity={0.1} />
      <Coordinates.Cartesian xAxis={false} yAxis={false} />
      <Line.Segment point1={[PLANE.x[0], 0]} point2={[PLANE.x[1], 0]} color="var(--site-fg-muted)" weight={1} />
      <Line.Segment point1={[0, PLANE.y[0]]} point2={[0, PLANE.y[1]]} color="var(--site-fg-muted)" weight={1} />

      {#if show === 'totals'}
        <Line.Segment point1={CORNERS[1]} point2={CORNERS[2]} color="var(--ink-sea)" weight={2} svg={{ 'stroke-dasharray': '6 5' }} />
        <Line.Segment point1={CORNERS[0]} point2={CORNERS[3]} color="var(--ink-red)" weight={2} svg={{ 'stroke-dasharray': '6 5' }} />
      {/if}
      {#if before}
        <Line.ThroughPoints point1={before.tail} point2={along(before)} color="var(--ink-orange)" weight={2} opacity={0.6} svg={{ 'stroke-dasharray': '3 6' }} />
      {/if}
      <Line.ThroughPoints point1={neuron.tail} point2={along(neuron)} color="var(--ink-orange)" weight={3} />

      {#each dots as d, i (i)}{@render dot(d.at, d.wants, d.right)}{/each}
      <Text x={2.6} y={-0.2} latex="x_1" size={17} />
      <Text x={-0.24} y={1.72} latex="x_2" size={17} />
      <Text x={1} y={-0.34} latex="1" size={14} />
      <Text x={-0.34} y={1} latex="1" size={14} />

      <Vector tail={neuron.tail} {tip} color="var(--ink-orange)" weight={3} />
      <Text x={name[0]} y={name[1]} latex={'\\mathbf{w}'} color="var(--ink-orange-text)" size={18} />
      {#if show !== 'learn'}
        {#if show !== 'no-bias'}
          <MovablePoint bind:x={() => neuron.tail[0], (x) => moveTail([x, neuron.tail[1]])} bind:y={() => neuron.tail[1], (y) => moveTail([neuron.tail[0], y])} constrain={besideTip} color="var(--ink-orange)" label="The line" />
        {/if}
        <MovablePoint bind:x={() => tip[0], (x) => moveTip([x, tip[1]])} bind:y={() => tip[1], (y) => moveTip([tip[0], y])} constrain={besideTail} color="var(--ink-orange)" label="Tip of the weights arrow" />
      {/if}
    </Mafs>
  </div>

  <div class="under">
    <p class="numbers">
      <span><Tex math="w_1" /> = <b>{fmt(neuron.w[0])}</b></span>
      <span><Tex math="w_2" /> = <b>{fmt(neuron.w[1])}</b></span>
      <span><Tex math="b" /> = <b>{fmt(b, 2)}</b></span>
    </p>
    <p class="legend"><span><i class="one"></i>says 1</span><span><i class="zero"></i>says 0</span></p>
  </div>

  {#if show === 'sums'}
    <ul class="sums">
      {#each dots as d, i (i)}
        <li>
          <span>{d.at[0]} × <b>{factor(neuron.w[0])}</b> + {d.at[1]} × <b>{factor(neuron.w[1])}</b> <b>{b < 0 ? '−' : '+'} {fmt(Math.abs(b), 2)}</b> =</span>
          <strong>{fmt(d.z, 2)}</strong>
          <span class={d.says ? 'sea' : 'red'}>→ {d.says}</span>
          <span class={d.right ? 'tick' : 'cross'}>{d.right ? '✓' : '✗'}<span class="sr-only">{d.right ? 'right' : 'wrong'}</span></span>
        </li>
      {/each}
    </ul>
  {:else if show === 'totals'}
    <dl class="totals">
      <dt class="sea">the two 1s</dt><dd>{factor(ones[0], 2)} + {factor(ones[1], 2)} = <strong>{fmt(ones[0] + ones[1], 2)}</strong></dd>
      <dt class="red">the two 0s</dt><dd>{factor(zeros[0], 2)} + {factor(zeros[1], 2)} = <strong>{fmt(zeros[0] + zeros[1], 2)}</strong></dd>
    </dl>
  {/if}

  {#if show === 'learn'}
    <p class="status" role="status">
      {#if right === 4}
        Nothing left to fix. That took {fixes} fixes.
      {:else if fixed}
        Fix {fixes}. It said {fixed.says} at {fmtRow(fixed.at, 0)}, so half of {fmtRow(fixed.at, 0)} {fixed.says ? 'came off' : 'went onto'} <Tex math={'\\mathbf{w}'} /> and 0.5 {fixed.says ? 'came off' : 'went onto'} <Tex math="b" />.
      {:else}
        {right} of 4 right so far.
      {/if}
    </p>
    <div class="chips">
      <button type="button" disabled={right === 4} onclick={fixOne}>Fix one mistake</button>
      <button type="button" disabled={fixes === 0} onclick={() => startOver()}>Start over</button>
    </div>
  {:else if show !== 'totals'}
    <p class="status" role="status">
      {#if right === 4}
        <span class="ok">All four right.</span> This neuron does {gate}.
      {:else}
        {right} of 4 right.{#if gate === 'XOR' || show === 'no-bias'}{' '}Your best so far is {best}.{/if}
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
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  .wrong {
    fill: none;
    stroke: var(--site-fg);
    stroke-width: 2.5;
    stroke-dasharray: 4 3;
    vector-effect: non-scaling-stroke;
  }

  .under { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.4rem 1.5rem; }
  .numbers, .legend { display: flex; flex-wrap: wrap; gap: 0.3rem 1.25rem; font-variant-numeric: tabular-nums; }
  .numbers b { color: var(--ink-orange-text); }
  .legend span { display: inline-flex; align-items: center; gap: 0.4rem; }
  .legend i { width: 1rem; height: 1rem; border: 1px solid; border-radius: var(--radius-sm); }
  .legend .one { border-color: var(--ink-sea); background: color-mix(in srgb, var(--ink-sea) 16%, transparent); }
  .legend .zero { border-color: var(--ink-red); background: color-mix(in srgb, var(--ink-red) 10%, transparent); }

  .sums, .totals {
    display: grid;
    align-items: baseline;
    gap: 0.3rem clamp(0.4rem, 2vw, 0.9rem);
    font-family: var(--font-mono);
    font-size: clamp(0.75rem, 3.3vw, 1rem);
    font-variant-numeric: tabular-nums;
  }
  .sums { grid-template-columns: repeat(4, auto); justify-content: start; margin: 0; padding: 0; list-style: none; }
  .sums li { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; margin: 0; white-space: nowrap; }
  .sums b { color: var(--ink-orange-text); font-weight: 600; }
  .sums strong { text-align: right; }
  /* Four of these sums only fit side by side with their answers if the spaces give a little. */
  @media (max-width: 480px) {
    .sums { word-spacing: -0.35em; }
  }
  .totals { grid-template-columns: auto auto; justify-content: start; }
  .totals dd { text-align: right; }
  .totals strong { font-size: 1.15em; }
  .sea { color: var(--ink-sea-text); font-weight: 600; }
  .red { color: var(--ink-red-text); font-weight: 600; }
  .ok, .tick { color: var(--ok-text); font-weight: 700; }
  .cross { font-weight: 700; }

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
  button:hover:enabled { border-color: var(--river); }
  button:disabled { opacity: 0.5; cursor: default; }
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }
</style>
