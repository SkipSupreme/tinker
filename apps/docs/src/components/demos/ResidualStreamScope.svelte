<script lang="ts">
  /**
   * One letter's row of 64 numbers on its way up through the trained model. Attention
   * and the MLP each add a row of their own, and nothing takes the place of what was there.
   */
  import { onMount } from 'svelte';
  import { M18_CONFIG } from '../../lib/m18/engine/config';
  import { encode, nameOf } from '../../lib/m18/text';
  import { trainedModel } from './attention';
  import { ADDED, pieces, running, scores } from './stream';
  import { softmax } from './surprise';

  interface Props {
    /**
     * 1  the first block, with the sum of whichever number you pick
     * 4  the whole stack, with what the model would guess at every height
     */
    blocks?: 1 | 4;
  }
  let { blocks = 4 }: Props = $props();

  const { dModel: WIDE } = M18_CONFIG;
  /** From the last tenth of the plays, so the model never trained on it. */
  const TEXT = 'that they saw the kin';
  const NEXT = 'g';
  const names = $derived(blocks === 1 ? ['goes in', 'attention', 'MLP'] : ['the start', ...ADDED]);

  interface Letter {
    /** What each piece hands over, and what they come to so far. */
    rows: Float32Array[];
    sums: Float32Array[];
    /** The five likeliest next letters after every addition. */
    guesses: { id: number; chance: number }[][];
  }
  let letter = $state.raw<Letter | null>(null);
  let failed = $state(false);
  let added = $state(0);
  let column = $state(28);

  const up = $derived(blocks === 1 ? 2 : added);
  const now = $derived(letter?.sums[up]);
  const guess = $derived(blocks === 4 && letter ? letter.guesses[added] : []);
  /** The tallest bar in the picture. */
  const tallest = $derived(letter ? Math.max(...[...letter.rows, ...letter.sums].flatMap((row) => Array.from(row, Math.abs))) : 1);

  onMount(async () => {
    try {
      const weights = await trainedModel();
      const all = pieces(weights, encode(TEXT)).slice(0, 2 * blocks + 1);
      const totals = running(all);
      const last = (table: Float32Array, width: number) => table.slice(-width);
      letter = {
        rows: all.map((table) => last(table, WIDE)),
        sums: totals.map((table) => last(table, WIDE)),
        guesses: totals.map((table) => {
          const chances = softmax(Array.from(last(scores(weights, table), M18_CONFIG.vocabSize)));
          return chances.map((chance, id) => ({ id, chance })).sort((a, b) => b.chance - a.chance).slice(0, 5);
        }),
      };
    } catch (e) {
      console.warn(e);
      failed = true;
    }
  });

  /** The bars of a row that point up, or the ones that point down, around a middle line at 1. */
  function bars(row: Float32Array | undefined, way: 1 | -1): string {
    let d = '';
    row?.forEach((value, i) => {
      if (value * way > 0) d += `M${i + 0.1} 1V${(1 - value / tallest).toFixed(3)}h.8V1z`;
    });
    return d;
  }

  /**
   * In hundredths. The totals are rounded, and each piece is the step from one total to
   * the next, so that anybody who adds up the column gets the number at the top.
   */
  const totals = $derived(letter?.sums.map((sum) => Math.round(100 * sum[column - 1])) ?? []);
  const show = (hundredths: number | undefined) => (hundredths === undefined ? '' : (hundredths / 100).toFixed(2).replace('-', '−'));
  const step = (i: number) => (i === 0 ? totals[0] : totals[i] - totals[i - 1]);
  const signed = (hundredths: number | undefined) => (hundredths !== undefined && hundredths >= 0 ? '+' : '') + show(hundredths);
  const isNext = (id: number) => nameOf(id) === NEXT;
  const percent = (p: number) => (p < 0.005 ? '<1%' : `${Math.round(100 * p)}%`);
</script>

{#snippet strip(row: Float32Array | undefined)}
  <svg class="strip" viewBox="0 0 {WIDE} 2" preserveAspectRatio="none" aria-hidden="true">
    {#if blocks === 1}<g class="pick"><rect x={column - 1} width="1" height="2" /><path d="M{column - 0.5} 0V2" /></g>{/if}
    <path class="up" d={bars(row, 1)} />
    <path class="down" d={bars(row, -1)} />
  </svg>
{/snippet}

<div class={['widget', { one: blocks === 1 }]}>
  <p class="try">{blocks === 1 ? 'Slide along the row to any of its 64 numbers, and check the sum.' : 'Add the rows one at a time. When does it find the g?'}</p>

  <div class="top">
    <p class="text">{TEXT.slice(0, -1)}<b>{TEXT.at(-1)}</b>{#if guess[0]}<u class={{ right: isNext(guess[0].id) }}>{nameOf(guess[0].id)}</u>{/if}</p>
    {#if blocks === 4}
      <div class="guess" role="img" aria-label="Its best guesses for the next letter: {guess.map(({ id, chance }) => `${nameOf(id)} ${percent(chance)}`).join(', ')}">
        {#each guess as { id, chance } (id)}
          <span class={{ right: isNext(id) }}><small>{percent(chance)}</small><i style:height="{4 * chance}rem"></i><b>{nameOf(id)}</b></span>
        {/each}
      </div>
    {/if}
  </div>
  {#if !letter}<p class="note">{failed ? "The model didn't load. Check your connection and reload the page." : 'Opening the model.'}</p>{/if}

  <!-- Written from the start up, and drawn from the bottom up. -->
  <ol class="stack">
    {#each names as name, i (name)}
      <li class={{ waiting: i > up }}>
        <span class={['line', { first: i === 0 }]}><i>{i === 0 ? '' : '+'}</i></span>
        <span class="name">{name}</span>
        {@render strip(letter?.rows[i])}
        {#if blocks === 1}<span class="number">{i === 0 ? show(totals[0]) : signed(step(i))}</span>{/if}
      </li>
    {/each}
    <li class="total">
      <span class="line last"><i></i></span>
      <span class="name">{blocks === 1 ? 'comes out' : 'the row now'}</span>
      {@render strip(now)}
      {#if blocks === 1}<span class="number">{show(totals[2])}</span>{/if}
    </li>
  </ol>

  {#if blocks === 1}
    <label class="along">
      <span class="name">number {column}</span>
      <input type="range" min="1" max={WIDE} bind:value={column} aria-valuetext="{column} of {WIDE}: {show(step(0))} plus {show(step(1))} plus {show(step(2))} makes {show(totals[2])}" />
    </label>
  {:else}
    <label class="climb">
      <span>Rows added <b>{added}</b> of {ADDED.length}</span>
      <input type="range" min="0" max={ADDED.length} bind:value={added} aria-valuetext="{added === 0 ? 'only the start' : `up to ${names[added]}`}{guess[0] ? `. Best guess: ${nameOf(guess[0].id)}, ${percent(guess[0].chance)}` : ''}" />
    </label>
  {/if}
</div>

<style>
  .widget {
    --side: 1.75rem 7rem;
    display: grid;
    gap: 0.75rem;
    padding: clamp(0.9rem, 2.5vw, 1.4rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
  }
  .widget > * { min-width: 0; }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  .note { font-size: 0.875rem; color: var(--site-fg-muted); }
  .text { font-family: var(--font-display); font-size: 1.25rem; }
  .text b { padding: 0 0.15em; border-radius: 3px; background: var(--ink-sea-text); color: var(--on-ink); font-weight: 600; }
  .text u { margin-left: 0.15em; padding: 0 0.2em; border: 1.5px dashed var(--site-fg-muted); border-radius: 3px; text-decoration: none; }
  .text .right { border: 1.5px solid var(--ink-teal); }

  .top { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 0.75rem 1.5rem; }
  .guess { display: flex; align-items: end; gap: 0.5rem; width: min(17rem, 100%); height: 7.25rem; }
  .guess span { display: grid; flex: 1 1 0; justify-items: center; min-width: 0; }
  .guess small { font-size: 0.8125rem; font-variant-numeric: tabular-nums; }
  .guess i { width: 100%; min-height: 2px; border-radius: 4px 4px 0 0; background: color-mix(in srgb, var(--site-fg-muted) 45%, transparent); }
  .guess b { font-family: var(--font-display); font-size: 1.15rem; line-height: 1.5; }
  .guess .right i { background: var(--ink-teal); }

  .stack { display: flex; flex-direction: column-reverse; margin: 0; padding: 0; list-style: none; }
  .stack li { display: grid; grid-template-columns: var(--side) minmax(0, 1fr); align-items: center; margin: 0; height: 2.1rem; }
  .one .stack li { grid-template-columns: var(--side) minmax(0, 1fr) 3.5rem; height: 3.4rem; }
  .name { font-size: 0.9375rem; }
  .number { text-align: right; font-variant-numeric: tabular-nums; }
  .stack .total { height: 3rem; border-bottom: 1.5px solid var(--site-border); font-weight: 650; }
  .one .stack .total { height: 3.6rem; }
  .waiting { color: var(--site-fg-muted); }
  .waiting .strip { opacity: 0.35; }

  /* The stream itself, going up on the left with a plus wherever something joins it. */
  .line { position: relative; align-self: stretch; display: grid; place-items: center; }
  .line::before { content: ''; position: absolute; inset: 0 auto 0 50%; width: 3px; transform: translateX(-50%); background: var(--ink-sea); }
  .line.first::before { top: 0; bottom: 50%; }
  .line.last::before { top: 50%; bottom: 0; }
  .line i { position: relative; display: grid; place-items: center; width: 1.25rem; height: 1.25rem; border-radius: 50%; background: var(--ink-sea-text); color: var(--on-ink); font-style: normal; font-weight: 700; line-height: 1; }
  .line:is(.first, .last) i { width: 0.7rem; height: 0.7rem; }
  .waiting .line::before { opacity: 0.3; }
  .waiting .line i { background: var(--demo-card); color: var(--site-fg-muted); box-shadow: inset 0 0 0 1.5px var(--input-border); }

  .strip { display: block; width: 100%; height: 100%; border-radius: var(--radius-sm); }
  .up { fill: var(--ink-sea); }
  .down { fill: var(--ink-red); }
  .pick { opacity: 0.3; }
  .pick rect { fill: var(--ink-orange); }
  /* On a phone a column is a hair wide. This keeps it visible. */
  .pick path { stroke: var(--ink-orange); stroke-width: 5px; vector-effect: non-scaling-stroke; }

  label { font-weight: 600; font-variant-numeric: tabular-nums; }
  .along { display: grid; grid-template-columns: var(--side) minmax(0, 1fr) 3.5rem; align-items: center; }
  .along .name { grid-column: 2; }
  /* The middle of the thumb stays under the middle of the bar. */
  .along input { width: calc(100% - 100% / 64 + 20px); margin-left: calc(100% / 128 - 10px); }
  .climb { display: grid; }
  .climb input { width: 100%; }
  @media (max-width: 480px) {
    .widget { --side: 1.5rem 5.4rem; }
    .name { font-size: 0.8125rem; }
    .one .stack li, .along { grid-template-columns: var(--side) minmax(0, 1fr) 3.1rem; }
    .one .number { font-size: 0.9375rem; }
  }
</style>
