<script lang="ts">
  /**
   * From the model's 65 scores to one letter. The scores are what our recorded run gave
   * at every place in a line of The Taming of the Shrew, which it never trained on.
   */
  import { untrack } from 'svelte';
  import { seededRng } from '../../lib/m18/engine/rng';
  import { pick, rank } from '../../lib/m18/sampler';
  import { nameOf, VOCAB } from '../../lib/m18/text';
  import Letter from '../m14/Letter.svelte';
  import LetterBars from '../m14/LetterBars.svelte';
  import { percent } from '../m14/letters';
  import { runningTotals } from './chance';
  import data from './next-letter.json';
  import { fmt } from './row-vectors';

  interface Props {
    /**
     * line   top-p alone: the letters end to end, and a line that cuts them off
     * knobs  temperature, top-k and top-p, one after the other
     */
    show?: 'line' | 'knobs';
  }
  let { show = 'line' }: Props = $props();

  const ALL = 65;
  /** The table has this many letters, and the rest share a row. */
  const ROWS = 12;
  /** After "My tongue will tell the ange". */
  const OPENS_AT = 28;

  /** How many letters of the line it has read. */
  let at = $state(OPENS_AT);
  let temperature = $state(1);
  let topK = $state(ROWS + 1);
  let topP = $state(untrack(() => (show === 'line' ? 0.5 : 1)));
  const inK = $derived(topK > ROWS ? ALL : topK);

  const scores = $derived(data.scores[at]);
  const ranked = $derived(rank(scores, { temperature, topK: inK, topP }));
  const sum = (ps: readonly number[]): number => ps.reduce((a, b) => a + b, 0);

  // line
  const totals = $derived(runningTotals(ranked.p));
  /** In the order of the alphabet, which is how the bars want them. */
  const byId = (share: (p: number, i: number) => number): number[] => {
    const chances = new Array<number>(ALL).fill(0);
    ranked.ids.forEach((id, i) => (chances[id] = share(ranked.p[i], i)));
    return chances;
  };

  // knobs
  const heldByK = $derived(sum(ranked.p.slice(0, inK)));
  const columns = $derived([
    ranked.p,
    ranked.p.map((p, i) => (i < inK ? p / heldByK : 0)),
    ranked.p.map((p, i) => (i < ranked.kept ? p / ranked.mass : 0)),
  ]);
  let dice = seededRng('tinker');
  let thrown = $state<number[]>([]);
  /** Which row the last throw landed on. */
  let landed = $state(-1);
  /** Everything under ten percent gets one decimal, so a column lines up, and only what was cut looks like nothing. */
  function share(p: number): string {
    if (p === 0) return 'cut';
    if (p < 0.0005) return '<0.1%';
    const isWhole = p >= 0.9995 || (p >= 0.095 && p < 0.995);
    return `${(100 * p).toFixed(isWhole ? 0 : 1)}%`;
  }
  const isUntouched = $derived(temperature === 1 && topK > ROWS && topP === 1 && thrown.length === 0);

  function roll(times: number): void {
    const next = [...thrown];
    for (let i = 0; i < times; i++) {
      landed = pick(ranked, dice());
      next.push(ranked.ids[landed]);
    }
    thrown = next.slice(-60);
  }
  /** Letters thrown with other settings would only confuse. */
  function clear(): void {
    thrown = [];
    landed = -1;
  }
  function reset(): void {
    [temperature, topK, topP] = [1, ROWS + 1, 1];
    dice = seededRng('tinker');
    clear();
  }
</script>

{#snippet bar(p: number)}
  <td class={['bar', { cut: p === 0 }]}><i style:width="{100 * p}%"></i><span>{share(p)}</span></td>
{/snippet}

<div class="widget">
  <p class="try">
    {#if show === 'line'}
      Drag the orange line to 0.90. Then move along the text and watch how many letters stay in.
    {:else}
      Turn one knob at a time. What does each of them do to the bars? Then throw for a letter.
    {/if}
  </p>

  <p class="source">{data.line.slice(0, at)}<span class="gap">?</span>{#if show === 'line'}<span class="rest">{data.line.slice(at + 1)}</span>{/if}</p>

  {#if show === 'line'}
    <label class="along">
      <span>It has read <strong>{at}</strong> {at === 1 ? 'letter' : 'letters'}</span>
      <input type="range" min="1" max={data.line.length - 1} bind:value={at} />
    </label>

    <LetterBars chances={byId((p, i) => (i < ranked.kept ? p / ranked.mass : 0))} outline={byId((p) => p)} order={ranked.ids} label="Its chances after the cut" />

    <div>
      <div class="strip" aria-hidden="true">
        {#each ranked.ids as id, i (id)}
          <span class={{ cut: i >= ranked.kept }} style:left="{100 * (totals[i] - ranked.p[i])}%" style:width="{100 * ranked.p[i]}%">{ranked.p[i] > 0.045 ? nameOf(id) : ''}</span>
        {/each}
        <i style:left="{100 * topP}%"></i>
      </div>
      <input class="under" type="range" min="0" max="1" step="0.01" aria-label="Top-p" bind:value={topP} />
    </div>

    <p class="says" role="status">
      Top-p is <strong>{fmt(topP, 2)}</strong>.
      {#if ranked.kept === 1}
        <Letter is={VOCAB[ranked.ids[0]]} first /> gets there alone, so nothing else stays in.
      {:else if ranked.kept === ALL}
        All 65 letters stay in.
      {:else}
        It takes <strong>{ranked.kept}</strong> letters to get there, so <span class="number">{ranked.kept}</span> stay in. Together they had <span class="number">{percent(ranked.mass)}</span>.
      {/if}
    </p>
  {:else}
    <div class="knobs">
      <label>
        <span>Temperature <strong>{fmt(temperature, 1)}</strong></span>
        <input type="range" min="0.1" max="2" step="0.1" bind:value={temperature} oninput={clear} />
      </label>
      <label>
        <span>Top-k <strong>{topK > ROWS ? 'off' : topK}</strong></span>
        <input type="range" min="1" max={ROWS + 1} bind:value={topK} oninput={clear} aria-valuetext={topK > ROWS ? 'off' : String(topK)} />
      </label>
      <label>
        <span>Top-p <strong>{topP === 1 ? 'off' : fmt(topP, 2)}</strong></span>
        <input type="range" min="0.05" max="1" step="0.05" bind:value={topP} oninput={clear} aria-valuetext={topP === 1 ? 'off' : fmt(topP, 2)} />
      </label>
    </div>

    <table>
      <thead>
        <tr><th scope="col"><span class="sr-only">letter</span></th><th scope="col">score ÷ {fmt(temperature, 1)}</th><th scope="col">chance</th><th scope="col">after top-k</th><th scope="col">after top-p</th></tr>
      </thead>
      <tbody>
        {#each ranked.ids.slice(0, ROWS) as id, i (id)}
          <tr class={{ picked: i === landed }}>
            <th scope="row"><b>{nameOf(id)}</b></th>
            <td>{fmt(scores[id] / temperature, 2)}</td>
            {#each columns as column, c (c)}{@render bar(column[i])}{/each}
          </tr>
        {/each}
        <tr class={{ picked: landed >= ROWS }}>
          <th scope="row" colspan="2">{ALL - ROWS} others</th>
          {#each columns as column, c (c)}{@render bar(sum(column.slice(ROWS)))}{/each}
        </tr>
      </tbody>
    </table>

    <div class="buttons">
      <button type="button" class="button plain" onclick={() => roll(1)}>Throw once</button>
      <button type="button" class="button plain" onclick={() => roll(20)}>Throw 20</button>
      <button type="button" class="button quiet" disabled={isUntouched} onclick={reset}>Start over</button>
    </div>
    <p class="says" role="status">
      {#if thrown.length > 0}
        Thrown: <code>{thrown.map(nameOf).join(' ')}</code>
      {:else}
        A throw picks from the last column.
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
  .widget > :global(*) { min-width: 0; }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  strong, .number { font-variant-numeric: tabular-nums; }

  .source {
    padding: 0.6rem 1rem;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
    font-family: var(--font-display);
    font-size: 1.125rem;
    line-height: 1.6;
    white-space: pre-wrap;
  }
  .gap { padding: 0 0.3em; border-radius: 3px; background: var(--ink-orange-text); color: var(--on-ink); }
  .rest { color: var(--site-fg-muted); }
  .along { display: grid; }

  /* A letter's width is its chance, so all 65 together are exactly as wide as the strip. */
  .strip { position: relative; height: 3.25rem; border-radius: var(--radius-sm); background: var(--demo-stage); }
  .strip span {
    position: absolute;
    top: 0;
    bottom: 0;
    display: grid;
    place-items: center;
    overflow: hidden;
    border-right: 1px solid var(--demo-card);
    background: color-mix(in srgb, var(--ink-sea) 30%, transparent);
    font-family: var(--font-mono);
    font-weight: 600;
  }
  .strip .cut { background: color-mix(in srgb, var(--site-fg) 9%, transparent); color: var(--site-fg-muted); font-weight: 400; }
  .strip i { position: absolute; top: -0.35rem; bottom: -0.9rem; width: 3px; margin-left: -1.5px; border-radius: 2px; background: var(--ink-orange); }
  /* A slider's thumb is 20px wide and stops at the ends, so this is where its middle is over the same number. */
  .under { display: block; width: calc(100% + 20px); margin: 0 -10px; }

  .says { min-height: 3em; line-height: 1.5; }
  .says code { overflow-wrap: anywhere; }
  .buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem; }

  /* Each knob is over the column it changes, which starts after two columns and three gaps. */
  .knobs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.4rem; padding: 0 0.4rem 0 calc(3rem + 6rem + 3 * 0.4rem); }
  .knobs label { display: grid; padding-right: 1.1rem; font-weight: 600; }
  .knobs label span { display: flex; justify-content: space-between; }
  .knobs strong { font-weight: 400; }

  table { display: table; width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0.4rem 0.2rem; margin: 0; }
  th, td { padding: 0.15rem 0.5rem; border: 0; font-weight: 400; text-align: left; }
  td { font-variant-numeric: tabular-nums; }
  thead th { font-size: 0.875rem; color: var(--site-fg-muted); }
  thead th:nth-child(1) { width: 3rem; }
  thead th:nth-child(2) { width: 6rem; }
  th b { font-family: var(--font-mono); font-size: 1.0625rem; }
  .bar { position: relative; border-radius: var(--radius-sm); background: color-mix(in srgb, var(--site-fg) 5%, transparent); }
  .bar i { position: absolute; inset: 0 auto 0 0; border-radius: var(--radius-sm); background: color-mix(in srgb, var(--ink-sea) 34%, transparent); }
  .bar span { position: relative; }
  .cut { color: var(--site-fg-muted); }
  .picked .bar:last-child i { background: color-mix(in srgb, var(--ink-orange) 55%, transparent); }
  .picked th b { padding: 0 0.35em; border-radius: 3px; background: var(--ink-orange-text); color: var(--on-ink); }

  @media (max-width: 640px) {
    .knobs { grid-template-columns: minmax(0, 1fr); padding: 0; }
    .knobs label { padding: 0; }
    table { border-spacing: 0.25rem 0.2rem; font-size: 0.875rem; }
    th, td { padding: 0.15rem 0.3rem; }
    thead th { font-size: 0.8125rem; line-height: 1.25; vertical-align: bottom; }
    thead th:nth-child(1) { width: 1.6rem; }
    thead th:nth-child(2) { width: 3.4rem; }
    .says { min-height: 4.5em; }
  }
  @media (max-width: 360px) {
    table { border-spacing: 0.15rem 0.2rem; font-size: 0.8125rem; }
    th, td { padding: 0.15rem 0 0.15rem 0.25rem; }
    .picked th b { margin-left: -0.15em; padding: 0 0.15em; }
    thead th { font-size: 0.75rem; }
    thead th:nth-child(1) { width: 1.35rem; }
    thead th:nth-child(2) { width: 2.7rem; }
    .says { min-height: 6em; }
  }
</style>
