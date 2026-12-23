<script lang="ts">
  /** Where the numbers of a transformer are, as bars on one scale. */
  import { untrack } from 'svelte';
  import { M18_CONFIG } from '../../lib/m18/engine/config';
  import { budget, matrices, readable, type Shape } from './budget';

  interface Props {
    /**
     * block  the four matrices of one block
     * model  everything, for this course's model and for some famous ones
     */
    show?: 'block' | 'model';
  }
  let { show = 'model' }: Props = $props();

  const { vocabSize, contextLen, dModel, nLayer, dFF } = M18_CONFIG;
  const YOURS: Shape = { vocab: vocabSize, context: contextLen, width: dModel, blocks: nLayer, times: dFF / dModel };
  const GPT2: Shape = { vocab: 50_257, context: 1024, width: 768, blocks: 12, times: 4, biases: true };
  const MODELS: { name: string; shape: Shape }[] = [
    { name: 'your model', shape: YOURS },
    { name: 'GPT-2 small', shape: GPT2 },
    { name: 'GPT-2 XL', shape: { ...GPT2, width: 1600, blocks: 48 } },
    { name: 'GPT-3', shape: { ...GPT2, context: 2048, width: 12_288, blocks: 96 } },
  ];
  const WIDTHS = [16, 32, 64, 128, 256, 512, 768, 1024, 1600, 2048, 4096, 8192, 12_288];
  const BLOCKS = [1, 2, 4, 8, 12, 16, 24, 32, 48, 64, 96];

  let shape = $state.raw<Shape>(untrack(() => YOURS));
  const isOpen = (s: Shape) => s.vocab === shape.vocab && s.width === shape.width && s.blocks === shape.blocks;

  const count = (n: number) => n.toLocaleString('en-US');
  const whole = $derived(budget(shape));
  const bars = $derived.by(() => {
    if (show === 'model') {
      return [
        { name: 'token table', numbers: whole.tokens },
        { name: 'positions', numbers: whole.positions },
        { name: 'attention', numbers: whole.attention },
        { name: 'MLPs', numbers: whole.mlp },
        { name: 'LayerNorms', numbers: whole.norms },
      ];
    }
    const four = matrices(shape).map(({ name, rows, cols }, i) => ({ name: `${i < 2 ? 'attention' : 'MLP'}, ${name}`, sum: `${count(rows)} × ${count(cols)}`, numbers: rows * cols }));
    return [...four, { name: 'two LayerNorms', sum: `4 × ${count(shape.width)}`, numbers: 4 * shape.width }];
  });
  const total = $derived(bars.reduce((sum, { numbers }) => sum + numbers, 0));
  const share = (numbers: number) => {
    const percent = (100 * numbers) / total;
    return percent < 0.1 ? '<0.1%' : `${percent.toFixed(percent < 9.95 ? 1 : 0)}%`;
  };
</script>

{#snippet slider(label: string, stops: number[], value: number, set: (n: number) => void)}
  <label>
    <span>{label} <b>{count(value)}</b></span>
    <input type="range" min="0" max={stops.length - 1} value={stops.indexOf(value)} oninput={(e) => set(stops[Number(e.currentTarget.value)])} aria-valuetext={count(value)} />
  </label>
{/snippet}

<div class="widget">
  {#if show === 'block'}
    <p class="try">Make the row twice as wide. What happens to the total?</p>
  {:else}
    <p class="try">Go through the four models. Which part is always the biggest? And what becomes of the token table?</p>
    <div class="chips">
      {#each MODELS as { name, shape: s } (name)}
        <button type="button" aria-pressed={isOpen(s)} onclick={() => (shape = s)}>{name}</button>
      {/each}
    </div>
  {/if}

  <div class="sliders">
    {@render slider('Numbers in a row:', show === 'block' ? WIDTHS.slice(0, 8) : WIDTHS, shape.width, (width) => (shape = { ...shape, width }))}
    {#if show === 'model'}{@render slider('Blocks:', BLOCKS, shape.blocks, (blocks) => (shape = { ...shape, blocks }))}{/if}
  </div>

  <dl>
    {#each bars as { name, numbers, ...bar } (name)}
      <div>
        <dt>{name}{#if 'sum' in bar}<small>{bar.sum}</small>{/if}</dt>
        <dd><span class="track"><i style:width="{(100 * numbers) / total}%"></i></span><b>{readable(numbers)}</b><span class="share">{share(numbers)}</span></dd>
      </div>
    {/each}
  </dl>

  <p class="total" role="status">{readable(total)} <span>numbers to learn{show === 'block' ? ' in one block' : ''}</span></p>
</div>

<style>
  .widget {
    display: grid;
    gap: 1rem;
    padding: clamp(0.9rem, 2.5vw, 1.4rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
    font-variant-numeric: tabular-nums;
  }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }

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

  .sliders { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr)); gap: 0.25rem 2rem; }
  label { display: grid; }
  label b { color: var(--ink-orange-text); }

  dl { display: grid; gap: 0.55rem; margin: 0; }
  dt small { margin-left: 0.6rem; font: 0.875rem var(--font-mono); color: var(--site-fg-muted); }
  dd { display: grid; grid-template-columns: minmax(0, 1fr) 7.4rem 3.6rem; align-items: center; gap: 0.75rem; margin: 0; }
  dd > :not(.track) { text-align: right; white-space: nowrap; }
  .share { color: var(--site-fg-muted); }
  .track { height: 1rem; border-radius: 0 var(--radius-sm) var(--radius-sm) 0; background: color-mix(in srgb, var(--site-fg) 8%, transparent); }
  .track i { display: block; min-width: 1px; height: 100%; border-radius: 0 var(--radius-sm) var(--radius-sm) 0; background: var(--ink-sea); }
  @media (max-width: 480px) {
    dd { grid-template-columns: minmax(0, 1fr) 6.6rem 3.4rem; gap: 0.5rem; }
  }

  .total { font-size: 1.6rem; font-weight: 700; line-height: 1.3; }
  .total span { font-size: 1rem; font-weight: 400; }
</style>
