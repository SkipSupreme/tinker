<script lang="ts">
  /**
   * How many numbers a stack of layers has to learn. Every pair of neighboring
   * widths makes a matrix, and every neuron can have a bias on top.
   */
  import { untrack } from 'svelte';

  type Name = 'traced' | 'digits' | 'mlp';
  interface Props {
    /** The network it opens with. */
    start?: Name;
  }
  let { start = 'traced' }: Props = $props();

  const NETWORKS: Record<Name, { name: string; widths: number[]; biases: boolean }> = {
    traced: { name: 'the one you traced', widths: [2, 3, 1], biases: true },
    digits: { name: 'a digit reader', widths: [784, 32, 10], biases: true },
    mlp: { name: "your model's MLP", widths: [64, 256, 64], biases: false },
  };
  /** The sliders step through these. Going up by 1 would take a while to reach 784. */
  const WIDTHS = [1, 2, 3, 4, 5, 8, 10, 16, 32, 64, 100, 128, 200, 256, 400, 512, 784, 1000];
  const MOST = 5;

  let widths = $state(untrack(() => [...NETWORKS[start].widths]));
  let biases = $state(untrack(() => NETWORKS[start].biases));

  const count = (n: number) => n.toLocaleString('en-US');
  const gaps = $derived(
    widths.slice(1).map((to, i) => ({ from: widths[i], to, total: widths[i] * to + (biases ? to : 0) })),
  );
  const total = $derived(gaps.reduce((sum, gap) => sum + gap.total, 0));

  const isOpen = (n: Name) => NETWORKS[n].biases === biases && `${NETWORKS[n].widths}` === `${widths}`;
  function open(n: Name) {
    widths = [...NETWORKS[n].widths];
    biases = NETWORKS[n].biases;
  }
  const nameOf = (i: number) => (i === 0 ? 'numbers in' : i === widths.length - 1 ? 'numbers out' : widths.length === 3 ? 'hidden neurons' : `neurons in hidden layer ${i}`);
</script>

{#snippet between(gap: (typeof gaps)[number])}
  <li class="gap">
    <span class="sum">{count(gap.from)} × {count(gap.to)}{biases ? ` + ${count(gap.to)}` : ''} = <strong>{count(gap.total)}</strong></span>
    <span class="track"><i style:width="{(100 * gap.total) / total}%"></i></span>
  </li>
{/snippet}

<div class="widget">
  <p class="try">Make a layer wider and watch its two neighbors. Which slider costs the most?</p>

  <div class="chips">
    {#each Object.keys(NETWORKS) as Name[] as n (n)}
      <button type="button" aria-pressed={isOpen(n)} onclick={() => open(n)}>{NETWORKS[n].name}</button>
    {/each}
  </div>

  <ol class="layers">
    {#each widths as width, i (i)}
      {#if i > 0}{@render between(gaps[i - 1])}{/if}
      <li class="layer">
        <span><b>{count(width)}</b> {width === 1 ? nameOf(i).replace('numbers', 'number').replace('neurons', 'neuron') : nameOf(i)}</span>
        <input
          type="range"
          min="0"
          max={WIDTHS.length - 1}
          value={WIDTHS.indexOf(width)}
          oninput={(e) => (widths[i] = WIDTHS[Number(e.currentTarget.value)])}
          aria-label={nameOf(i)}
          aria-valuetext={count(width)}
        />
      </li>
    {/each}
  </ol>

  <p class="total" role="status">{count(total)} <span>numbers to learn</span></p>

  <div class="chips">
    <button type="button" aria-pressed={biases} onclick={() => (biases = !biases)}>biases</button>
    <button type="button" disabled={widths.length === MOST} onclick={() => widths.splice(-1, 0, widths[widths.length - 2])}>add a hidden layer</button>
    <button type="button" disabled={widths.length === 2} onclick={() => widths.splice(-2, 1)}>remove one</button>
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
  button:hover:enabled { border-color: var(--river); }
  button:disabled { opacity: 0.5; cursor: default; }
  button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  .layers { display: grid; gap: 0.35rem; margin: 0; padding: 0; list-style: none; }
  .layers li { display: grid; gap: 0 1.5rem; align-items: center; margin: 0; }
  @media (min-width: 640px) {
    .layers li { grid-template-columns: 20.5rem 1fr; }
  }
  .layer b { color: var(--ink-orange-text); }
  .gap { padding: 0.45rem 0.8rem; border-radius: var(--radius-lg); background: var(--demo-stage); }
  .sum { font-family: var(--font-mono); font-size: clamp(0.85rem, 3.6vw, 1rem); white-space: nowrap; }
  .track { height: 0.9rem; border-radius: var(--radius-sm); background: color-mix(in srgb, var(--site-fg) 8%, transparent); }
  .track i { display: block; height: 100%; border-radius: var(--radius-sm); background: var(--ink-sea); }

  .total { font-size: 1.6rem; font-weight: 700; line-height: 1.3; }
  .total span { font-size: 1rem; font-weight: 400; }
</style>
