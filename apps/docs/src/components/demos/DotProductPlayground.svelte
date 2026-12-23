<script lang="ts">
  import { Coordinates, Line, Mafs, MovablePoint, Tex, Text, Vector, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { CHART, clamp, factor, fmt, inChart, labelSpot, wideBar, type Segment } from './row-vectors';

  interface Props {
    /**
     * number   one number and three goals
     * recipes  the same number worked out two ways
     * cosine   v holds still while sliders turn and stretch u
     */
    show?: 'number' | 'recipes' | 'cosine';
  }
  let { show = 'number' }: Props = $props();

  // Written in the markup, {u} would be the variable.
  const U = '\\mathbf{u}';
  const V = '\\mathbf{v}';

  let ux = $state(1);
  let uy = $state(2);
  let vx = $state(3);
  let vy = $state(1);

  // cosine
  const RESTING: Vec2 = [2, 0.5];
  let turn = $state(50);
  let length = $state(1);

  const v = $derived<Vec2>(show === 'cosine' ? RESTING : [vx, vy]);
  const u = $derived.by((): Vec2 => {
    if (show !== 'cosine') return [ux, uy];
    const angle = Math.atan2(RESTING[1], RESTING[0]) + (turn * Math.PI) / 180;
    return [length * Math.cos(angle), length * Math.sin(angle)];
  });

  const lengthU = $derived(Math.hypot(...u));
  const lengthV = $derived(Math.hypot(...v));
  /** Handles move in tenths, so rounding here only removes floating-point dust. */
  const dot = $derived(Math.round((u[0] * v[0] + u[1] * v[1]) * 1e4) / 1e4);
  /** An arrow with no length has no direction, so there is no angle to speak of. */
  const hasAngle = $derived(lengthU > 0 && lengthV > 0);
  const theta = $derived(Math.atan2(Math.abs(u[0] * v[1] - u[1] * v[0]), dot));
  const square = $derived(hasAngle && dot === 0);
  /** Which way from u to v is shorter: 1 for counterclockwise. Either will do when they point opposite ways. */
  const way = $derived(u[0] * v[1] - u[1] * v[0] > 1e-9 ? 1 : -1);

  const unit = (p: Vec2, size: number): Vec2 => [(p[0] / Math.hypot(...p)) * size, (p[1] / Math.hypot(...p)) * size];
  const corner = $derived.by((): string => {
    if (!hasAngle) return '';
    const size = square ? 0.3 : 0.6;
    const [p, q] = [unit(u, size), unit(v, size)];
    if (square) return `M${p[0]} ${p[1]}L${p[0] + q[0]} ${p[1] + q[1]}L${q[0]} ${q[1]}`;
    return `M${p[0]} ${p[1]}A${size} ${size} 0 0 ${way > 0 ? 1 : 0} ${q[0]} ${q[1]}`;
  });

  /** Where the shadow of u ends, on the line through v. */
  const foot = $derived<Vec2>(lengthV > 0 ? [(dot / lengthV ** 2) * v[0], (dot / lengthV ** 2) * v[1]] : [0, 0]);

  const lines = $derived<Segment[]>([[[0, 0], u], [[0, 0], v], ...(show === 'recipes' ? [[u, foot], [[0, 0], foot]] as Segment[] : [])]);
  const uName = $derived(labelSpot(u, lines));
  const vName = $derived(labelSpot(v, [...lines, [uName, uName]]));
  /** Beside the middle of the arc. */
  const thetaName = $derived.by((): Vec2 => {
    const angle = Math.atan2(u[1], u[0]) + (way * theta) / 2;
    return labelSpot([0.6 * Math.cos(angle), 0.6 * Math.sin(angle)], [...lines, [uName, uName], [vName, vName]], { reach: 0.28 });
  });

  const GOALS = [
    { says: '15 or more', met: () => dot >= 15 },
    { says: 'exactly 0', met: () => square },
    { says: '−10 or less', met: () => dot <= -10 },
  ];
  let done = $state([false, false, false]);
  let stage: HTMLDivElement;
  $effect(() => {
    if (show !== 'number') return;
    const at = GOALS.findIndex((goal, i) => !done[i] && goal.met());
    if (at === -1) return;
    done[at] = true;
    celebrateCorrect(stage);
  });

  /** A bar that grows right from the middle for a positive number and left for a negative one. */
  const bar = (value: number, most: number) => {
    const share = 50 * clamp(value / most, -1, 1);
    return `left: ${50 + Math.min(0, share)}%; width: ${Math.abs(share)}%`;
  };
</script>

<div class="widget">
  <p class="try">
    {#if show === 'number'}
      Drag the arrows and watch the number. Can you reach all three goals?
    {:else if show === 'recipes'}
      Drag the arrows. Can you make the two answers disagree?
    {:else}
      Slide the length of <Tex math={U} />. Which of the two numbers stays put?
    {/if}
  </p>

  <div class="stage" bind:this={stage}>
    <Mafs {...CHART} label="Two arrows from the same point">
      <Coordinates.Cartesian />
      {#if show === 'recipes' && hasAngle}
        <Line.Segment {...wideBar([0, 0], foot, 'var(--ink-sea)')} />
        <Line.Segment point1={u} point2={foot} color="var(--ink-sea)" weight={1.5} svg={{ 'stroke-dasharray': '5 5' }} />
      {/if}
      {#if show !== 'number' || square}
        <path d={corner} class="corner" />
      {/if}
      <Vector tail={[0, 0]} tip={u} color="var(--ink-sea)" weight={3} />
      <Vector tail={[0, 0]} tip={v} color="var(--ink-red)" weight={3} />
      {#if show !== 'cosine'}
        <MovablePoint bind:x={ux} bind:y={uy} constrain={inChart} color="var(--ink-sea)" label="Tip of u" />
        <MovablePoint bind:x={vx} bind:y={vy} constrain={inChart} color="var(--ink-red)" label="Tip of v" />
      {/if}
      <Text x={uName[0]} y={uName[1]} latex={U} color="var(--ink-sea-text)" size={18} />
      <Text x={vName[0]} y={vName[1]} latex={V} color="var(--ink-red-text)" size={18} />
      {#if show !== 'number' && hasAngle && !square && theta > 0.01}
        <Text x={thetaName[0]} y={thetaName[1]} latex="\theta" size={17} />
      {/if}
    </Mafs>
  </div>

  {#if show === 'number'}
    <div class="hero">
      <Tex math={`${U}\\cdot${V}`} />
      <div class="meter" aria-hidden="true"><i style={bar(dot, 17)}></i></div>
      <strong role="status">{fmt(dot, 2)}</strong>
    </div>
    <ul class="goals">
      {#each GOALS as goal, i (goal.says)}
        <li class={{ met: done[i] }}><span class="tick" aria-hidden="true">{done[i] ? '✓' : ''}</span>{goal.says}<span class="sr-only">{done[i] ? ', done' : ', not yet'}</span></li>
      {/each}
    </ul>
  {:else if show === 'recipes'}
    <div class="recipes">
      <div>
        <p class="recipe"><Tex math="u_1v_1+u_2v_2" /></p>
        <p class="working">{fmt(u[0])} × {factor(v[0])} + {factor(u[1])} × {factor(v[1])}</p>
        <strong>{fmt(dot, 2)}</strong>
      </div>
      <div>
        <p class="recipe"><Tex math={`|${U}|\\,|${V}|\\cos\\theta`} /></p>
        {#if hasAngle}
          <p class="working">{fmt(lengthU, 2)} × {fmt(lengthV, 2)} × cos {fmt((theta * 180) / Math.PI)}°</p>
          <strong>{fmt(lengthU * lengthV * Math.cos(theta), 2)}</strong>
        {:else}
          <p class="working">No length, so no angle</p>
          <strong>{fmt(0, 2)}</strong>
        {/if}
      </div>
    </div>
  {:else}
    <div class="sliders">
      <label><span><Tex math="\theta" /> = {turn}°</span><input type="range" min="0" max="180" step="5" bind:value={turn} aria-label="Angle between u and v, in degrees" /></label>
      <label><span><Tex math={`|${U}|`} /> = {fmt(length)}</span><input type="range" min="0.5" max="2.2" step="0.1" bind:value={length} aria-label="Length of u" /></label>
    </div>
    <div class="hero">
      <Tex math={`${U}\\cdot${V}`} />
      <div class="meter" aria-hidden="true"><i style={bar(dot, 2.2 * lengthV)}></i></div>
      <strong>{fmt(dot, 2)}</strong>
      <Tex math="\cos\theta" />
      <div class="meter" aria-hidden="true"><i style={bar(Math.cos(theta), 1)}></i></div>
      <strong>{fmt(Math.cos(theta), 2)}</strong>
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
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  .corner {
    fill: none;
    stroke: var(--site-fg);
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }

  strong {
    font-family: var(--font-mono);
    font-size: 1.6rem;
    font-weight: 700;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
  }
  .hero {
    display: grid;
    grid-template-columns: auto 1fr 6.2rem;
    align-items: center;
    gap: 0.5rem 1rem;
    font-size: 1.1rem;
  }
  .hero strong { text-align: right; }
  .meter {
    position: relative;
    height: 12px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--site-fg) 10%, transparent);
  }
  /* Where zero is. */
  .meter::after {
    content: '';
    position: absolute;
    inset: -4px auto -4px calc(50% - 1px);
    width: 2px;
    background: var(--site-fg-muted);
  }
  .meter i {
    position: absolute;
    inset-block: 0;
    background: var(--ink-teal);
  }

  .goals {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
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

  .recipes { display: grid; gap: 0.75rem; }
  .recipes > div {
    padding: 0.8rem 1rem;
    border-radius: var(--radius-lg);
    background: var(--site-surface);
  }
  .working {
    margin: 0.35rem 0 0.25rem;
    font-family: var(--font-mono);
    font-size: 0.95rem;
    font-variant-numeric: tabular-nums;
  }
  .sliders { display: grid; gap: 0.25rem 1.5rem; font-variant-numeric: tabular-nums; }
  .sliders label { display: grid; grid-template-columns: 5.5rem 1fr; align-items: center; }
  @media (min-width: 640px) {
    .recipes, .sliders { grid-template-columns: 1fr 1fr; }
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
