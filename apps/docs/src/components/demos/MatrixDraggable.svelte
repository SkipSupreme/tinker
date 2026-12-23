<script lang="ts">
  import { untrack } from 'svelte';
  import { Coordinates, Line, Mafs, MovablePoint, Point, Polygon, Tex, Text, Vector, type Vec2 } from 'svelte-mafs';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { CHART, apply, bothInChart, det, factor, fmt, fmtRow, gridAlong, inChart, inverse, labelSpot, lineThrough, sides, times, wideBar, type Matrix, type Segment } from './row-vectors';

  interface Props {
    /**
     * drag   move the two arrows, or try some famous matrices
     * blend  sliders walk along the arrows to find x @ A
     * match  three shapes to build by hand
     * chain  one matrix after another
     */
    show?: 'drag' | 'blend' | 'match' | 'chain';
    /** For `drag`: what to read off, in place of the famous matrices. */
    facts?: ('det' | 'rank' | 'inverse')[];
    /** What to try, in one line. */
    ask?: string;
    start?: Matrix;
  }
  const IDENTITY: Matrix = [[1, 0], [0, 1]];
  let { show = 'drag', facts = [], ask, start = IDENTITY }: Props = $props();

  const TURN: Matrix = [[0, 1], [-1, 0]];
  const SHEAR: Matrix = [[1, 0], [1, 1]];
  const FAMOUS: { name: string; m: Matrix }[] = [
    { name: 'do nothing', m: IDENTITY },
    { name: 'quarter turn', m: TURN },
    { name: 'shear', m: SHEAR },
    { name: 'flip', m: [[-1, 0], [0, 1]] },
    { name: 'collapse', m: [[1.2, 0.6], [0.6, 0.3]] },
  ];
  const SHAPES: { name: string; m: Matrix }[] = [
    { name: 'twice as big', m: [[2, 0], [0, 2]] },
    { name: 'a quarter turn clockwise', m: [[0, -1], [1, 0]] },
    { name: 'upside down, like a reflection in water', m: [[1, 0], [0, -1]] },
  ];
  const ASKS = {
    drag: 'Press each button and watch the two arrows. Then drag the arrows yourself.',
    blend: 'Set the steps with the sliders. Then press the buttons and watch the same steps land somewhere new.',
    match: 'Drag the two arrows until the shape fits the dashed one.',
    chain: 'Press R, then S. Start over and press S, then R.',
  };

  /** Where [1, 0] and [0, 1] land: the rows of A. */
  const [startI, startJ] = untrack(() => start);
  const i = $state({ x: startI[0], y: startI[1] });
  const j = $state({ x: startJ[0], y: startJ[1] });
  function set([r1, r2]: Matrix) {
    [i.x, i.y] = r1;
    [j.x, j.y] = r2;
  }
  const besideI = bothInChart(() => [i.x, i.y]);
  const besideJ = bothInChart(() => [j.x, j.y]);

  // chain
  const MOVES = { R: TURN, S: SHEAR };
  type Move = keyof typeof MOVES;
  let chain = $state<Move[]>([]);
  let before = $state<Move[]>([]);
  const product = (moves: Move[]) => moves.reduce((m, move) => times(m, MOVES[move]), IDENTITY);
  /** Whether the square is still in the chart after one more move. */
  const fits = (move: Move) => {
    const corner = apply([1, 1], times(A, MOVES[move]));
    return chain.length < 4 && inChart(corner).every((c, k) => c === corner[k]);
  };
  function startOver() {
    if (chain.length > 0) before = chain;
    chain = [];
  }

  const A = $derived<Matrix>(show === 'chain' ? product(chain) : [[i.x, i.y], [j.x, j.y]]);
  const same = (m: Matrix, n: Matrix) => m.flat().every((v, k) => v === n.flat()[k]);

  // Tenths times tenths, so rounding only removes floating-point dust and flat means exactly flat.
  const area = $derived(Math.round(det(A) * 100) / 100);
  const rank = $derived(area !== 0 ? 2 : A.flat().some(Boolean) ? 1 : 0);
  const undo = $derived(inverse(A));

  // blend
  let x1 = $state(1.5);
  let x2 = $state(1);
  const steps1 = $derived<Vec2>([x1 * A[0][0], x1 * A[0][1]]);
  const steps2 = $derived<Vec2>([x2 * A[1][0], x2 * A[1][1]]);
  const landed = $derived(apply([x1, x2], A));

  // match
  let shape = $state(0);
  let matched = $state(false);
  let stage: HTMLDivElement;
  $effect(() => {
    if (show !== 'match' || matched || !same(A, SHAPES[shape].m)) return;
    matched = true;
    celebrateCorrect(stage);
  });
  function nextShape() {
    shape = (shape + 1) % SHAPES.length;
    matched = false;
    set(IDENTITY);
  }

  /** A second outline to compare with: the shape to match, or the last chain. */
  const ghost = $derived(show === 'match' ? SHAPES[shape].m : show === 'chain' && before.length > 0 ? product(before) : null);

  // An F has no symmetry, so a flipped plane cannot pass for a turned one.
  const SQUARE: Vec2[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const LETTER: Vec2[] = [[0.28, 0.18], [0.28, 0.82], [0.76, 0.82], [0.76, 0.68], [0.43, 0.68], [0.43, 0.56], [0.67, 0.56], [0.67, 0.42], [0.43, 0.42], [0.43, 0.18]];
  const under = (m: Matrix, points: Vec2[]) => points.map((p) => apply(p, m));

  const lines = $derived.by((): Segment[] => {
    const drawn = show === 'blend' ? [[steps1, landed] as Segment] : [SQUARE, LETTER].flatMap((shape) => sides(under(A, shape)));
    if (ghost) drawn.push(...sides(under(ghost, SQUARE)), ...sides(under(ghost, LETTER)));
    return [lineThrough(A[0]), lineThrough(A[1]), ...drawn];
  });
  const iName = $derived(labelSpot(A[0], lines));
  const jName = $derived(labelSpot(A[1], [...lines, [iName, iName]]));
  const xName = $derived(labelSpot(landed, [...lines, [iName, iName], [jName, jName]], { half: 0.15 }));
</script>

{#snippet grid(m: Matrix, digits = 1)}
  <span class="matrix">
    {#each m as row, r (r)}
      <b class={r ? 'red' : 'sea'}>{fmt(row[0], digits)}</b><b class={r ? 'red' : 'sea'}>{fmt(row[1], digits)}</b>
    {/each}
  </span>
{/snippet}

<div class="widget">
  <p class="try">{ask ?? (show === 'drag' && facts.length > 0 ? 'Drag the two arrows.' : ASKS[show])}</p>

  <div class="stage" bind:this={stage}>
    <Mafs {...CHART} label="The plane after the matrix has moved it">
      <Coordinates.Cartesian />
      <path {...gridAlong(A[0], A[1])} class="grid" stroke="var(--ink-sea)" />
      <path {...gridAlong(A[1], A[0])} class="grid" stroke="var(--ink-red)" />

      {#if show === 'blend'}
        <Line.Segment {...wideBar([0, 0], steps1, 'var(--ink-sea)')} />
        <Line.Segment {...wideBar(steps1, landed, 'var(--ink-red)')} />
      {:else}
        <Polygon points={under(A, SQUARE)} color="var(--site-fg-muted)" weight={1.5} fillColor="var(--ink-sun)" fillOpacity={0.35} />
        <Polygon points={under(A, LETTER)} color="var(--site-fg)" weight={1} fillColor="var(--site-fg)" fillOpacity={0.8} />
      {/if}
      {#if ghost}
        <Polygon points={under(ghost, SQUARE)} color="var(--ink-teal)" weight={2.5} svg={{ 'stroke-dasharray': '7 5' }} />
        <Polygon points={under(ghost, LETTER)} color="var(--ink-teal)" weight={1.5} svg={{ 'stroke-dasharray': '4 3' }} />
      {/if}

      <Vector tail={[0, 0]} tip={A[0]} color="var(--ink-sea)" weight={3} />
      <Vector tail={[0, 0]} tip={A[1]} color="var(--ink-red)" weight={3} />
      {#if show === 'drag' || show === 'match'}
        <MovablePoint bind:x={i.x} bind:y={i.y} constrain={besideJ} color="var(--ink-sea)" label="Where i-hat lands, row 1" />
        <MovablePoint bind:x={j.x} bind:y={j.y} constrain={besideI} color="var(--ink-red)" label="Where j-hat lands, row 2" />
      {/if}
      {#if A[0].some(Boolean)}<Text x={iName[0]} y={iName[1]} latex="\hat\imath" color="var(--ink-sea-text)" size={20} />{/if}
      {#if A[1].some(Boolean)}<Text x={jName[0]} y={jName[1]} latex="\hat\jmath" color="var(--ink-red-text)" size={20} />{/if}
      {#if show === 'blend'}
        <Point x={landed[0]} y={landed[1]} color="var(--site-fg)" />
        <Text x={xName[0]} y={xName[1]} latex={'\\mathbf{x}A'} size={18} />
      {/if}
    </Mafs>
  </div>

  {#if show === 'blend'}
    <div class="sliders">
      <label><span><Tex math="x_1" /> = {fmt(x1)}</span><input type="range" min="-1.5" max="1.5" step="0.5" bind:value={x1} aria-label="x1, steps along i-hat" /></label>
      <label><span><Tex math="x_2" /> = {fmt(x2)}</span><input type="range" min="-1.5" max="1.5" step="0.5" bind:value={x2} aria-label="x2, steps along j-hat" /></label>
    </div>
  {/if}
  {#if show === 'blend' || (show === 'drag' && facts.length === 0)}
    <div class="chips">
      {#each FAMOUS as { name, m } (name)}
        <button type="button" aria-pressed={same(A, m)} onclick={() => set(m)}>{name}</button>
      {/each}
    </div>
  {:else if show === 'chain'}
    <div class="chips">
      <button type="button" disabled={!fits('R')} onclick={() => chain.push('R')}><Tex math="R" /> quarter turn</button>
      <button type="button" disabled={!fits('S')} onclick={() => chain.push('S')}><Tex math="S" /> shear</button>
      <button type="button" disabled={chain.length === 0} onclick={startOver}>start over</button>
    </div>
  {/if}

  <div class="facts">
    {#if show === 'blend'}
      <div class="walk">
        <span>{fmt(x1)} ×</span><b class="sea">{fmtRow(A[0])}</b><span>=</span><b class="sea">{fmtRow(steps1, 2)}</b>
        <span>{fmt(x2)} ×</span><b class="red">{fmtRow(A[1])}</b><span>=</span><b class="red">{fmtRow(steps2, 2)}</b>
        <i class="total"></i>
        <span class="wide">x @ A =</span><b>{fmtRow(landed, 2)}</b>
      </div>
    {:else}
      <div class="named">
        <Tex math={show === 'chain' ? `${chain.join('') || 'I'}=` : 'A='} />
        {@render grid(A)}
        <span class="notes"><span>where <Tex math="\hat\imath" /> lands</span><span>where <Tex math="\hat\jmath" /> lands</span></span>
      </div>
    {/if}
    {#if facts.includes('inverse')}
      <div class="named"><Tex math={'A^{-1}='} />{#if undo}{@render grid(undo, 2)}{:else}<strong>none</strong>{/if}</div>
    {/if}
    {#if facts.includes('det')}
      <p class="fact"><Tex math={'\\det A='} /> {fmt(A[0][0])} × {factor(A[1][1])} − {factor(A[0][1])} × {factor(A[1][0])} = <strong>{fmt(area, 2)}</strong></p>
    {/if}
    {#if facts.includes('rank')}
      <p class="fact">rank <strong>{rank}</strong></p>
    {/if}
  </div>

  {#if show === 'drag'}
    <p class="status" role="status">
      {#if rank === 0}
        Everything is at the origin.
      {:else if rank === 1}
        Flat. Every point has landed on one line.
      {:else if facts.includes('det') && area > 0}
        The square covers {fmt(area, 2)} times the area it started with.
      {:else if facts.includes('det')}
        The square covers {fmt(-area, 2)} times the area it started with, and it is flipped over.
      {:else if area < 0}
        Flipped over. The F reads backwards.
      {:else}
        The grid still covers the whole plane.
      {/if}
    </p>
  {:else if show === 'match'}
    <p class="status" role="status">
      {#if matched}
        That's {SHAPES[shape].name}. <button type="button" onclick={nextShape}>{shape === SHAPES.length - 1 ? 'Start again' : 'Next shape'}</button>
      {:else}
        Shape {shape + 1} of {SHAPES.length}: {SHAPES[shape].name}.
      {/if}
    </p>
  {:else if show === 'chain'}
    <p class="status" role="status">
      {#if chain.length > 0}<span>So far: <code>x @ {chain.join(' @ ')}</code></span>{:else}<span>Nothing has happened to <code>x</code> yet.</span>{/if}
      {#if !fits('R') || !fits('S')}<span>No room for more. Start over.</span>{/if}
      {#if before.length > 0}<span class="teal">Dashed, from last time: <code>x @ {before.join(' @ ')}</code></span>{/if}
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
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .stage {
    overflow: hidden;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .stage :global(svg) { width: 100%; height: auto; }
  .grid {
    fill: none;
    stroke-width: 1.25;
    vector-effect: non-scaling-stroke;
  }

  .sea { color: var(--ink-sea-text); }
  .red { color: var(--ink-red-text); }
  .teal { color: var(--ink-teal-text); }
  b { font-weight: 600; white-space: nowrap; }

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

  .sliders { display: grid; gap: 0.25rem 1.5rem; font-variant-numeric: tabular-nums; }
  .sliders label { display: grid; grid-template-columns: 5.5rem 1fr; align-items: center; }
  @media (min-width: 640px) {
    .sliders { grid-template-columns: 1fr 1fr; }
  }

  .facts { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 2rem; }
  .named { display: flex; align-items: center; gap: 0.6rem; }
  .matrix, .walk, .fact, .notes { font-variant-numeric: tabular-nums; }
  .matrix {
    position: relative;
    display: grid;
    grid-template-columns: auto auto;
    justify-items: end;
    gap: 0.1rem 1rem;
    padding: 0.2rem 0.7rem;
    font-family: var(--font-mono);
    line-height: 1.6;
  }
  .matrix::before, .matrix::after {
    content: '';
    position: absolute;
    inset-block: 0;
    width: 0.4rem;
    border: 2px solid var(--site-fg-muted);
  }
  .matrix::before { left: 0; border-right: 0; }
  .matrix::after { right: 0; border-left: 0; }
  .notes { display: grid; gap: 0.1rem; line-height: 1.6; color: var(--site-fg-muted); }
  .fact strong, .named strong { font-size: 1.25rem; }

  .walk {
    display: grid;
    grid-template-columns: repeat(4, auto);
    justify-items: end;
    gap: 0.15rem 0.7rem;
    font-family: var(--font-mono);
    font-size: clamp(0.8rem, 3.6vw, 1rem);
  }
  .walk .wide { grid-column: 1 / 4; }
  .total { grid-column: 1 / -1; justify-self: stretch; border-top: 1.5px solid var(--site-fg-muted); }

  .status { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem 1rem; min-height: 2.75rem; }
  code { white-space: nowrap; }
</style>
