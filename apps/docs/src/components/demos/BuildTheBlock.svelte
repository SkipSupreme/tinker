<script lang="ts">
  /**
   * One block to wire up: where the LayerNorm goes, and whether anything goes around the
   * layers. Both halves are always wired alike. Every wiring has been trained for real.
   */
  import { SvelteSet } from 'svelte/reactivity';
  import { Tex } from 'svelte-mafs';

  type Norm = 'front' | 'after' | 'none';

  /**
   * Held-out losses after the whole recipe: four blocks, 2,000 steps, the same starting
   * draws and the same text. scripts/m13/record_runs.py trains four of them, and
   * scripts/m16/depth_runs.py the two with the LayerNorm after the addition.
   */
  const LOSS: Record<Norm, { shortcut: number; bare: number }> = {
    front: { shortcut: 1.79, bare: 3.34 },
    after: { shortcut: 1.82, bare: 3.36 },
    none: { shortcut: 2.04, bare: 4.17 },
  };
  const COLUMNS: { norm: Norm; name: string }[] = [
    { norm: 'none', name: 'none' },
    { norm: 'after', name: 'after' },
    { norm: 'front', name: 'in front' },
  ];
  /** Where each half ends in the picture, in pixels from the top. */
  const HALVES = [
    { name: 'MLP', call: 'mlp', bottom: 228 },
    { name: 'attention', call: 'attn', bottom: 444 },
  ];
  /** And how far above that end things are: where the branch leaves, where it comes back, and the middle of every piece. */
  const LEAVES = 12;
  const JOINS = 146;
  const MIDDLE = { front: 50, layer: 102, shortcut: 79, after: 184 };

  /** A narrow phone has less than the 300 pixels this is drawn for. Everything moves closer together there, and nothing gets smaller to tap. */
  let width = $state(300);
  const line = $derived(0.213 * width);
  const branch = $derived(0.707 * width);

  let norm = $state<Norm>('none');
  let isAround = $state(false);

  const key = (n: Norm, around: boolean) => `${n} ${around}`;
  const built = new SvelteSet([key('none', false)]);
  function wire(n: Norm, around: boolean) {
    norm = n;
    isAround = around;
    built.add(key(n, around));
  }
  const place = (n: Norm) => wire(norm === n ? 'none' : n, isAround);

  const loss = $derived(LOSS[norm][isAround ? 'shortcut' : 'bare']);
  const out = $derived(
    isAround
      ? norm === 'after' ? 'N(N(N(N(x + a_1) + m_1) + a_2) + m_2)' : 'x + a_1 + m_1 + a_2 + m_2'
      : norm === 'after' ? 'N(m_2)' : 'm_2',
  );
  const says = $derived(
    !isAround
      ? 'Only what the last layer made. There is no way around any of them.'
      : norm === 'after'
        ? 'Everything is in there, and the bottom of it has been through four norms.'
        : 'A plain sum. Everything that went in is still there, untouched.',
  );
</script>

<div class="widget">
  <p class="try">Two of the six ways to wire this block are good. Tap the dashed pieces and find them.</p>

  <div class="sides">
    <div class="diagram" bind:clientWidth={width}>
      <svg {width} height="456" aria-hidden="true">
        <path class="stream" d="M{line} 456V{HALVES[1].bottom - LEAVES}m0 {LEAVES - JOINS}V{HALVES[0].bottom - LEAVES}m0 {LEAVES - JOINS}V8" />
        <path class="tip" d="M{line - 7} 14l7 -12l7 12z" />
        {#each HALVES as { bottom } (bottom)}
          <path class="branch" d="M{line} {bottom - LEAVES}H{branch}V{bottom - JOINS}H{line}" />
          {#if isAround}
            <path class="stream" d="M{line} {bottom - LEAVES}V{bottom - JOINS}" />
            <circle cx={line} cy={bottom - JOINS} r="11" />
            <path class="plus" d="M{line - 6} {bottom - JOINS}h12m-6 -6v12" />
          {/if}
        {/each}
      </svg>
      {#each HALVES as { name, bottom } (name)}
        <button type="button" style:left="{line}px" style:top="{bottom - MIDDLE.after}px" aria-pressed={norm === 'after'} aria-label="LayerNorm after the {name}" onclick={() => place('after')}>LayerNorm</button>
        <button type="button" style:left="{line}px" style:top="{bottom - MIDDLE.shortcut}px" aria-pressed={isAround} aria-label="shortcut around the {name}" onclick={() => wire(norm, !isAround)}>shortcut</button>
        <span class="layer" style:left="{branch}px" style:top="{bottom - MIDDLE.layer}px">{name}</span>
        <button type="button" style:left="{branch}px" style:top="{bottom - MIDDLE.front}px" aria-pressed={norm === 'front'} aria-label="LayerNorm in front of the {name}" onclick={() => place('front')}>LayerNorm</button>
      {/each}
    </div>

    <div class="result">
      <pre>{#each HALVES.toReversed() as { call }, i (call)}x = {#if norm === 'after'}<b class="norm">ln{i + 1}(</b>{/if}{#if isAround}<b class="sum">x + </b>{/if}{call}({#if norm === 'front'}<b class="norm">ln{i + 1}(</b>x<b class="norm">)</b>{:else}x{/if}){#if norm === 'after'}<b class="norm">)</b>{/if}{'\n'}{/each}</pre>
      <div role="status">
        <p>Two of these blocks in a row make</p>
        <p class="out"><Tex math={out} /></p>
        <p>{says}</p>
        <p class="note"><Tex math="a" /> is a row that attention made, <Tex math="m" /> one from an MLP, and <Tex math="N" /> is a LayerNorm.</p>
      </div>
      <table>
        <caption>Loss with four of them, trained</caption>
        <thead>
          <tr><th scope="col">LayerNorm</th>{#each COLUMNS as { name } (name)}<th scope="col">{name}</th>{/each}</tr>
        </thead>
        <tbody>
          {#each [false, true] as around (around)}
            <tr>
              <th scope="row">{around ? 'shortcut' : 'no shortcut'}</th>
              {#each COLUMNS as { norm: n } (n)}
                <td class={{ here: n === norm && around === isAround }}>{built.has(key(n, around)) ? LOSS[n][around ? 'shortcut' : 'bare'].toFixed(2) : '?'}</td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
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

  .sides { display: grid; gap: 1.25rem 2rem; justify-items: center; }
  .sides > * { min-width: 0; }
  @media (min-width: 680px) {
    .sides { grid-template-columns: 300px minmax(0, 1fr); align-items: center; }
  }

  .diagram { position: relative; width: min(300px, 100%); height: 456px; }
  svg { display: block; }
  path { fill: none; stroke-width: 3; stroke-linejoin: round; }
  .stream { stroke: var(--ink-sea); }
  .branch { stroke: color-mix(in srgb, var(--ink-sea) 45%, var(--demo-card)); }
  .tip { fill: var(--ink-sea); }
  circle { fill: var(--ink-sea-text); }
  .plus { stroke: var(--on-ink); stroke-width: 2.5; }
  .diagram :is(button, .layer) {
    position: absolute;
    box-sizing: border-box;
    display: grid;
    place-items: center;
    width: 40%;
    height: 44px;
    padding: 0;
    border-radius: var(--radius-pill);
    font-size: 0.9375rem;
    transform: translate(-50%, -50%);
  }
  button { border: 1.5px dashed var(--site-fg-muted); background: var(--demo-card); color: var(--site-fg-muted); cursor: pointer; }
  button:hover { border-color: var(--river); color: var(--site-fg); }
  button[aria-pressed='true'] { border: 1.5px solid var(--river); background: var(--river); color: var(--river-fg); }
  .diagram .layer { height: 40px; border-radius: var(--radius-md); background: var(--ink-sea-text); color: var(--on-ink); font-weight: 600; }

  .result { display: grid; gap: 1rem; width: 100%; }
  pre { margin: 0; padding: 0.8rem 1rem; overflow-x: auto; border-radius: var(--radius-lg); background: var(--demo-stage); color: var(--site-fg); font: 1rem/1.7 var(--font-mono); }
  .norm { color: var(--ink-teal-text); }
  .sum { color: var(--ink-sea-text); }
  .result > div { display: grid; align-content: start; gap: 0.4rem; min-height: 11.5rem; }
  .note { font-size: 0.875rem; color: var(--site-fg-muted); }
  .out { font-size: clamp(0.8rem, 4.1vw, 1rem); }

  table { display: table; width: 100%; margin: 0; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  caption { padding-bottom: 0.3rem; text-align: left; font-weight: 600; }
  :is(th, td) { padding: 0.35rem 0.4rem; border: 0; border-bottom: 1px solid var(--site-border); text-align: center; font-weight: 400; }
  tr > :first-child { padding-left: 0; text-align: left; color: var(--site-fg-muted); }
  td { font-weight: 600; }
  .here { background: color-mix(in srgb, var(--ink-orange) 25%, transparent); }
</style>
