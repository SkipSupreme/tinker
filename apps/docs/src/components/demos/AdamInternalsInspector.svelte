<script lang="ts">
  /**
   * Adam, opened up. The slopes in the first two views are real. They were
   * recorded over the first 100 steps of training the model this course ends with.
   */
  import { Coordinates, Mafs, MovablePoint, Tex, Text, type Constraint, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { clamp, fmt } from './row-vectors';

  interface Props {
    /**
     * pair      one learning rate, for two weights with very different slopes
     * averages  the two averages Adam keeps for one weight, and the step they make
     * start     the first steps, with the correction and without it
     */
    show?: 'pair' | 'averages' | 'start';
  }
  let { show = 'averages' }: Props = $props();

  const ASKS = {
    pair: 'Find a learning rate that suits both weights. Then switch to Adam and try again.',
    averages: 'Drag the marker along the run. Where does Adam take nearly a full step?',
    start: 'Every slope here is 1, so every step should be 1 as well. Turn the memory up.',
  };

  /** One number from the space's row of the embedding table, and one from Z's. In hundred-thousandths. */
  const SPACE = [6351, 7029, 7004, 8946, 8642, 7972, 8302, 7431, 6713, 6123, 5885, 5999, 5800, 5946, 5657, 5999, 6829, 7168, 7896, 7936, 8808, 8809, 7946, 4852, 3718, 5896, 6416, 6138, 5527, 6922, 5284, 1544, 1558, 4351, 3282, 2187, 2378, 2128, -1136, 1117, 2648, 3260, 2320, -3004, -312, 2013, -815, -1388, -392, -335, -1609, -949, -677, -2819, -211, -2857, -3940, -171, -961, -955, -3346, 561, 1719, -1074, -3988, -1232, 193, 2664, -877, -1082, -3347, -930, -3104, -2171, 2317, 1499, -541, -1131, -369, -773, 830, -3461, -1570, -2739, 2125, -908, 124, 1412, 971, -248, 222, -2333, -816, -321, -1819, -1057, 3946, -4406, -475, -2582].map((n) => n / 1e5);
  const Z = [89, 45, -24, -141, -232, -360, -459, -449, -407, -476, -393, -345, -382, -359, -387, -433, -461, -466, -516, -526, -561, -618, -572, -607, -404, -519, -675, -781, -806, -487, -415, -579, -501, -321, -470, -478, -497, -351, -540, -475, -428, -347, -394, -206, -342, -338, -385, -343, -332, 91, -113, -243, -119, -280, -279, -287, -290, -231, -175, -25, -201, -153, 36, -168, -142, -156, -130, 85, -160, 48, -147, -123, -120, -88, -90, -86, -129, -97, -85, -107, 199, -68, -54, -50, -58, -53, -57, -74, 72, -67, -59, 138, -42, -47, -35, 120, 85, 123, 97, -51].map((n) => n / 1e5);

  /**
   * The two averages after each step, done the way the model's own code does
   * them, and what they come to: 1 is a move of one whole learning rate.
   */
  function adam(slopes: number[], beta1: number, beta2: number, corrected = true) {
    let m = 0;
    let v = 0;
    return slopes.map((g, k) => {
      m = beta1 * m + (1 - beta1) * g;
      v = beta2 * v + (1 - beta2) * g * g;
      const mean = corrected ? m / (1 - beta1 ** (k + 1)) : m;
      const size = Math.sqrt(corrected ? v / (1 - beta2 ** (k + 1)) : v);
      return { mean, size, share: mean / (size + 1e-8) };
    });
  }

  // pair
  const RATES = [0.001, 0.0015, 0.002, 0.003, 0.005, 0.007, 0.01, 0.015, 0.02, 0.03, 0.05, 0.07, 0.1, 0.15, 0.2, 0.3, 0.5, 0.7, 1];
  const [NEAR, FAR] = [0.05, 0.3];
  let notch = $state(10);
  let usesAdam = $state(false);
  /** Where a weight has got to after each step, counting from where it was. */
  function walk(slopes: number[]) {
    let at = 0;
    const moves = usesAdam ? adam(slopes, 0.9, 0.95).map((s) => s.share) : slopes;
    const path = [0, ...moves.map((move) => (at -= RATES[notch] * move))];
    const furthest = Math.max(...path.map(Math.abs));
    return { path, off: furthest > FAR, stuck: furthest < NEAR };
  }
  const typical = (slopes: number[]) => Math.sqrt(slopes.reduce((sum, g) => sum + g * g, 0) / slopes.length);
  const weights = $derived([
    { from: 'the space', ink: 'sea', slope: typical(SPACE), ...walk(SPACE) },
    { from: 'Z', ink: 'red', slope: typical(Z), ...walk(Z) },
  ]);
  const suits = $derived(weights.every((w) => !w.off && !w.stuck));
  let stage = $state<HTMLDivElement>();
  /** Counts when the slider is let go, so sliding past it does not. */
  const look = () => suits && stage && celebrateCorrect(stage);

  // averages
  const SHOWN = 80;
  const BETA1 = [0, 0.5, 0.8, 0.9, 0.95, 0.99];
  const BETA2 = [0.5, 0.8, 0.9, 0.95, 0.99, 0.999];
  let first = $state(3);
  let second = $state(3);
  let at = $state(16);
  const run = $derived(adam(SPACE.slice(0, SHOWN), BETA1[first], BETA2[second]));
  const now = $derived(run[at - 1]);
  /** The longest steps the memories on offer make are over 5 learning rates. The chart grows for those. */
  const room = $derived(Math.max(1, ...run.map((s) => Math.abs(s.share) / 1.35)));
  const along: Constraint = ([x]) => {
    const t = clamp(Math.round(x), 1, SHOWN);
    return [t, run[t - 1].mean];
  };

  // start
  const STEADY = 60;
  const uncorrected = $derived(adam(Array(STEADY).fill(1), 0.9, BETA2[second], false).map((s) => s.share));

  // Drawing
  let width = $state(740);
  /** Room on the left for the numbers on the axis, the same on a phone as on a desk. */
  const gutter = (last: number) => (-46 * last) / (width - 46);
  /** A phone gets taller charts. Up and across have nothing to do with each other here, so nothing is distorted. */
  const tall = $derived(width < 480 ? 1.5 : 1);
  const line = (points: Vec2[]) => `M${points.map((p) => p.join(' ')).join('L')}`;
  const byStep = (values: number[], start = 1) => values.map((v, k): Vec2 => [k + start, v]);
</script>

{#snippet memory(name: string, math: string, list: number[], value: number, set: (n: number) => void)}
  <label class="long">
    <span>{name} <Tex {math} /> = {list[value]}</span>
    <input type="range" min="0" max={list.length - 1} step="1" bind:value={() => value, set} aria-label="{name}, {math === '\\beta_1' ? 'beta 1' : 'beta 2'}" aria-valuetext={String(list[value])} />
  </label>
{/snippet}

{#snippet steps(y: number)}
  {#each [20, 40, 60, 80] as t (t)}
    <Text x={t} {y} latex={String(t)} size={14} />
  {/each}
{/snippet}

<div class="widget">
  <p class="try">{ASKS[show]}</p>

  {#if show === 'pair'}
    <div class="chips" role="group" aria-label="How to turn a slope into a step">
      <button type="button" aria-pressed={!usesAdam} onclick={() => (usesAdam = false)}>Plain descent</button>
      <button type="button" aria-pressed={usesAdam} onclick={() => (usesAdam = true)}>Adam</button>
    </div>
    <div>
      <p class="caption"><span>up and down: how far the weight has moved</span><span>across: 100 steps</span></p>
      <div class="stage" bind:this={stage} bind:clientWidth={width}>
        <Mafs width={740} height={300 * tall} viewBox={{ x: [gutter(102), 102], y: [-0.38, 0.34] }} preserveAspectRatio={false} label="How far each of two weights has moved after each step">
          <Coordinates.Cartesian grid={false} xAxis={false} />
          <path d="M0 0H102" class="axis" />
          {@render steps(-0.35)}
          {#each weights as { ink, path } (ink)}
            <path d={line(byStep(path, 0))} class="line" stroke="var(--ink-{ink})" />
          {/each}
        </Mafs>
      </div>
    </div>
    <div class="sliders">
      <label>
        <span>learning rate <Tex math="\eta" /> = {RATES[notch]}</span>
        <input type="range" min="0" max={RATES.length - 1} step="1" bind:value={notch} onchange={look} aria-label="Learning rate" aria-valuetext={String(RATES[notch])} />
      </label>
    </div>
    <div role="status">
      <dl>
        {#each weights as { from, ink, slope, path, off, stuck } (ink)}
          <div>
            <dt><i class={ink}></i><span>{from}, typical slope {slope.toPrecision(2)}</span></dt>
            <dd>{off ? 'off the chart' : stuck ? 'hardly moved' : `moved ${fmt(Math.abs(path[path.length - 1]), 2)}`}</dd>
          </div>
        {/each}
      </dl>
    </div>
  {:else if show === 'averages'}
    <div>
      <p class="caption"><span>the slope at each of 80 steps, and the two averages</span></p>
      <div class="stage" bind:clientWidth={width}>
        <Mafs width={740} height={250 * tall} viewBox={{ x: [gutter(83), 83], y: [-0.1, 0.1] }} preserveAspectRatio={false} label="The slope of one weight at each step, with the average slope and the typical size of a slope">
          <path d="{line(byStep(run.map((s) => s.size)))}L{line(byStep(run.map((s) => -s.size)).reverse()).slice(1)}Z" class="size" />
          <Coordinates.Cartesian grid={false} xAxis={false} />
          <path d="M0 0H83" class="axis" />
          {#each byStep(SPACE.slice(0, SHOWN)) as [cx, cy] (cx)}
            <ellipse {cx} {cy} rx={(2.6 * (83 - gutter(83))) / width} ry={(2.6 * 0.2 * 740) / (250 * tall * width)} class="slope" />
          {/each}
          <path d={line(byStep(run.map((s) => s.mean)))} class="line" stroke="var(--ink-sea)" />
          <path d="M{at} -0.1V0.1" class="here" />
          <MovablePoint bind:x={at} y={now.mean} constrain={along} step={1} color="var(--ink-orange)" label="The step to look at" />
        </Mafs>
      </div>
    </div>
    <div>
      <p class="caption"><span>the step Adam takes, in learning rates</span><span>across: steps 1 to {SHOWN}</span></p>
      <div class="stage">
        <Mafs width={740} height={150 * tall} viewBox={{ x: [gutter(83), 83], y: [-2 * room, 1.4 * room] }} preserveAspectRatio={false} label="The step Adam takes each time, where 1 is a whole learning rate">
          {#each run as { share }, k (k)}
            <rect x={k + 0.68} width="0.64" y={Math.min(0, share)} height={Math.abs(share)} class={['bar', { now: k === at - 1 }]} />
          {/each}
          <path d="M0 0H83M0 {-1.3 * room}V{1.4 * room}" class="axis" />
          <path d="M0 1H83M0 -1H83" class="full" />
          {#each [1, -1] as y (y)}
            <Text x={gutter(83) / 2} {y} latex={String(y)} size={14} />
          {/each}
          {@render steps(-1.62 * room)}
        </Mafs>
      </div>
    </div>
    <div class="sliders">
      {@render memory('memory for the slope', '\\beta_1', BETA1, first, (n) => (first = n))}
      {@render memory('memory for its size', '\\beta_2', BETA2, second, (n) => (second = n))}
    </div>
    <div role="status">
      <dl>
        <div><dt><i class="sea"></i><span>average slope <Tex math={'\\hat m'} /> at step {at}</span></dt><dd>{fmt(now.mean, 3)}</dd></div>
        <div><dt><i class="band"></i><span>typical size <Tex math={'\\sqrt{\\hat v}'} /></span></dt><dd>{fmt(now.size, 3)}</dd></div>
        <div><dt><i class="orange"></i><span>the step, <Tex math={'\\hat m / \\sqrt{\\hat v}'} /></span></dt><dd>{fmt(now.share, 2)}</dd></div>
      </dl>
    </div>
  {:else}
    <div>
      <p class="caption"><span>up: how big the step is, in learning rates</span><span>across: {STEADY} steps</span></p>
      <div class="stage" bind:clientWidth={width}>
        <Mafs width={740} height={300 * tall} viewBox={{ x: [gutter(61), 61], y: [-1, 7.3] }} preserveAspectRatio={false} label="The size of each step, with the correction and without it">
          <Coordinates.Cartesian />
          <path d="M1 1H{STEADY}" class="line" stroke="var(--ink-teal)" />
          <path d={line(byStep(uncorrected))} class="line" stroke="var(--ink-red)" />
        </Mafs>
      </div>
    </div>
    <div class="sliders">
      {@render memory('memory for its size', '\\beta_2', BETA2.slice(2), second - 2, (n) => (second = n + 2))}
    </div>
    <div role="status">
      <dl>
        <div><dt><i class="teal"></i><span>with the correction</span></dt><dd>1 every time</dd></div>
        <div><dt><i class="red"></i><span>without it, the first step</span></dt><dd>{fmt(uncorrected[0], 2)}</dd></div>
        <div><dt><i class="red"></i><span>without it, the biggest step</span></dt><dd>{fmt(Math.max(...uncorrected), 2)}</dd></div>
      </dl>
    </div>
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

  .line { fill: none; stroke-width: 3; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
  .size { fill: var(--ink-red); fill-opacity: 0.12; stroke: var(--ink-red); stroke-opacity: 0.6; vector-effect: non-scaling-stroke; }
  .slope { fill: var(--site-fg-muted); }
  .axis { stroke: var(--mafs-fg); vector-effect: non-scaling-stroke; }
  .here { stroke: var(--ink-orange); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
  .full { stroke: var(--site-fg-muted); stroke-dasharray: 4 4; vector-effect: non-scaling-stroke; }
  .bar { fill: var(--ink-teal); }
  .bar.now { fill: var(--ink-orange); }

  .sliders { display: grid; gap: 0.25rem 1.5rem; font-variant-numeric: tabular-nums; }
  .sliders label { display: grid; grid-template-columns: 12.5rem 1fr; align-items: center; }
  .sliders .long { grid-template-columns: 17rem 1fr; }
  @media (max-width: 30rem) {
    .sliders label, .sliders .long { grid-template-columns: 1fr; }
  }

  .chips { display: flex; flex-wrap: wrap; gap: 0.6rem; }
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

  dl { display: grid; gap: 0.35rem; }
  dl div { display: flex; align-items: baseline; justify-content: space-between; gap: 0 1rem; }
  dt { display: flex; align-items: center; gap: 0.6rem; }
  dt i { flex: none; width: 18px; height: 3px; border-radius: 2px; }
  dt .sea { background: var(--ink-sea); }
  dt .red { background: var(--ink-red); }
  dt .teal { background: var(--ink-teal); }
  dt .orange { height: 12px; background: var(--ink-orange); }
  dt .band { height: 12px; border: 1px solid var(--ink-red); background: color-mix(in srgb, var(--ink-red) 12%, transparent); }
  dd { font-size: 1.15rem; font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
</style>
