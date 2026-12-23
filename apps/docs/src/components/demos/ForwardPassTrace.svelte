<script lang="ts">
  /**
   * Two numbers in, three hidden neurons, one number out, drawn as a network and
   * written as matrices. Press a neuron to see the sum behind it in both.
   */
  import { Tex } from 'svelte-mafs';
  import { factor, fmt } from './row-vectors';

  // Small whole numbers, so every sum can be done in your head. The lesson does them for x = [2, 1].
  const W1 = [[1, -2, 1], [2, 1, -1]];
  const B1 = [-1, 1, 0];
  const W2 = [[1], [3], [-2]];
  const B2 = [1];

  let x1 = $state(2);
  let x2 = $state(1);
  const x = $derived([x1, x2]);

  const layer = (row: number[], W: number[][], b: number[]) => b.map((bias, j) => row.reduce((sum, v, i) => sum + v * W[i][j], bias));
  const z = $derived(layer(x, W1, B1));
  const h = $derived(z.map((v) => Math.max(0, v)));
  const y = $derived(layer(h, W2, B2));

  /** The neuron being looked at: 0, 1 and 2 are hidden, 3 is the output. */
  let picked = $state(0);
  const isOutput = $derived(picked === 3);
  /** Its weights are one column of a matrix, and it has one bias. */
  const column = $derived(isOutput ? 0 : picked);
  const work = $derived(isOutput ? { from: h, W: W2, b: B2, sum: y[0] } : { from: x, W: W1, b: B1, sum: z[picked] });
  const weights = $derived(work.W.map((row) => row[column]));

  const num = (v: number) => fmt(v, 0);
  const spelled = $derived(
    `${work.from.map((v, i) => `${i ? factor(v, 0) : num(v)} × ${factor(weights[i], 0)}`).join(' + ')} ${work.b[column] < 0 ? '−' : '+'} ${num(Math.abs(work.b[column]))} = ${num(work.sum)}`,
  );

  // Where things are in the drawing, in percent of its width and height.
  const INPUTS = [[11, 28], [11, 72]];
  const HIDDEN = [[50, 15], [50, 50], [50, 85]];
  const OUTPUT = [89, 50];
  /** `at` is how far along the wire its weight is written, clear of the wide neurons in the middle. */
  const wires = $derived([
    ...HIDDEN.flatMap((to, j) => INPUTS.map((from, i) => ({ from, to, w: W1[i][j], on: picked === j, at: 0.42 }))),
    ...HIDDEN.map((from, i) => ({ from, to: OUTPUT, w: W2[i][0], on: isOutput, at: 0.58 })),
  ]);
</script>

{#snippet matrix(rows: number[][], name: string, lit: (row: number, column: number) => boolean, ink = '')}
  <span class="named">
    <span class="name"><Tex math={name} /></span>
    <span class="matrix" style:grid-template-columns="repeat({rows[0].length}, auto)">
      {#each rows as row, r (r)}
        {#each row as v, c (c)}<b class={[ink, { lit: lit(r, c) }]}>{num(v)}</b>{/each}
      {/each}
    </span>
  </span>
{/snippet}

<div class="widget">
  <p class="try">Press a neuron to see how it got its number. Then change x and watch everything follow.</p>

  <div class="net">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {#each wires as { from, to, on }, i (i)}
        <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} class={{ on }} />
      {/each}
    </svg>
    {#each wires.filter((wire) => wire.on) as { from, to, w, at }, i (i)}
      <span class="weight" style:left="{from[0] + at * (to[0] - from[0])}%" style:top="{from[1] + at * (to[1] - from[1])}%">× {num(w)}</span>
    {/each}
    {#each INPUTS as at, i (i)}
      <span class="node input" style:left="{at[0]}%" style:top="{at[1]}%">{num(x[i])}</span>
    {/each}
    {#each HIDDEN as at, j (j)}
      <button type="button" class="node" aria-pressed={picked === j} aria-label="Hidden neuron {j + 1}: sum {num(z[j])}, after ReLU {num(h[j])}" style:left="{at[0]}%" style:top="{at[1]}%" onclick={() => (picked = j)}>
        {num(z[j])} → {num(h[j])}
      </button>
    {/each}
    <button type="button" class="node" aria-pressed={isOutput} aria-label="Output neuron: {num(y[0])}" style:left="{OUTPUT[0]}%" style:top="{OUTPUT[1]}%" onclick={() => (picked = 3)}>{num(y[0])}</button>
  </div>

  <p class="status" role="status">
    <code>{spelled}</code>
    <span>
      {#if isOutput}
        No ReLU here, so {num(y[0])} is the answer.
      {:else if work.sum > 0}
        ReLU lets it through.
      {:else if work.sum === 0}
        ReLU leaves it at 0.
      {:else}
        ReLU turns that into 0.
      {/if}
    </span>
  </p>

  <div class="sliders">
    <label><span><Tex math="x_1" /> = <b class="orange">{num(x1)}</b></span><input type="range" min="-3" max="3" bind:value={x1} aria-label="x1" /></label>
    <label><span><Tex math="x_2" /> = <b class="orange">{num(x2)}</b></span><input type="range" min="-3" max="3" bind:value={x2} aria-label="x2" /></label>
  </div>

  <div class="sums">
    <div class="sum">
      {@render matrix([x], '\\mathbf{x}', () => !isOutput, 'orange')}
      <span class="then">@ {@render matrix(W1, 'W_1', (_, c) => c === picked)}</span>
      <span class="then">+ {@render matrix([B1], '\\mathbf{b}_1', (_, c) => c === picked)}</span>
      <span class="then">= {@render matrix([z], '\\mathbf{z}', (_, c) => c === picked)}</span>
    </div>
    <div class="sum">
      <span class="then">ReLU → {@render matrix([h], '\\mathbf{h}', (_, c) => isOutput || c === picked)}</span>
    </div>
    <div class="sum">
      {@render matrix([h], '\\mathbf{h}', () => isOutput)}
      <span class="then">@ {@render matrix(W2, 'W_2', () => isOutput)}</span>
      <span class="then">+ {@render matrix([B2], '\\mathbf{b}_2', () => isOutput)}</span>
      <span class="then">= {@render matrix([y], '\\mathbf{y}', () => isOutput)}</span>
    </div>
  </div>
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
  .orange { color: var(--ink-orange-text); }

  .net {
    position: relative;
    height: 13.5rem;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
    font-variant-numeric: tabular-nums;
  }
  .net svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  line { stroke: color-mix(in srgb, var(--site-fg) 24%, transparent); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
  line.on { stroke: var(--ink-sea); stroke-width: 3; }
  .weight, .node { position: absolute; transform: translate(-50%, -50%); white-space: nowrap; font-weight: 600; }
  .weight { padding: 0 0.35rem; border-radius: var(--radius-sm); background: var(--demo-stage); color: var(--ink-sea-text); }
  .node {
    display: grid;
    place-content: center;
    min-width: 2.75rem;
    height: 2.75rem;
    padding: 0 0.7rem;
    border: 2px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
  }
  .input { border-color: var(--ink-orange); color: var(--ink-orange-text); }
  button { cursor: pointer; font-size: 1rem; }
  button:hover { border-color: var(--river); }
  button[aria-pressed='true'] { border-color: var(--ink-sea); box-shadow: 0 0 0 2px var(--ink-sea); }

  .sliders { display: grid; gap: 0.25rem 1.5rem; font-variant-numeric: tabular-nums; }
  .sliders label { display: grid; grid-template-columns: 5rem 1fr; align-items: center; }
  @media (min-width: 640px) {
    .sliders { grid-template-columns: 1fr 1fr; }
  }

  .sums { display: flex; flex-wrap: wrap; align-items: center; gap: 0 2rem; }
  /* The names hang above the matrices, so there is room for them over every line, also where a sum wraps. */
  .sum { display: flex; flex-wrap: wrap; align-items: center; gap: 1.8rem 0.5rem; padding: 1.8rem 0 0.4rem; }
  .then { display: flex; align-items: center; gap: 0.5rem; }
  .named { position: relative; }
  .name { position: absolute; inset: auto 0 100%; color: var(--site-fg-muted); text-align: center; line-height: 1.6; }
  .matrix {
    position: relative;
    display: grid;
    justify-items: end;
    gap: 0.1rem;
    padding: 0.2rem 0.45rem;
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    line-height: 1.6;
  }
  .matrix::before, .matrix::after {
    content: '';
    position: absolute;
    inset-block: 0;
    width: 0.35rem;
    border: 2px solid var(--site-fg-muted);
  }
  .matrix::before { left: 0; border-right: 0; }
  .matrix::after { right: 0; border-left: 0; }
  .matrix b { justify-self: stretch; padding: 0 0.25rem; border-radius: var(--radius-sm); font-weight: 600; text-align: right; white-space: nowrap; }
  .lit { background: color-mix(in srgb, var(--ink-sun) 28%, transparent); }

  .status { display: flex; flex-wrap: wrap; align-items: center; gap: 0.2rem 1rem; }
  /* The sliders are right below, so this may not grow and shrink. The words get their own line wherever
     they might not fit beside the longest sum, and on a phone that sum closes up to stay on one line. */
  @media (max-width: 720px) {
    .status span { flex-basis: 100%; }
  }
  @media (max-width: 640px) {
    code { word-spacing: -0.25em; }
  }
  code { font-size: clamp(0.85rem, 3.6vw, 1rem); }
</style>
