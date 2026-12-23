<script lang="ts">
  /**
   * A table of pairs, counted in Shakespeare's plays, writes text. Either one letter at a
   * time, so you can see which row each letter comes from, or a few lines at once with a
   * temperature and a cut to play with. The dice are the same for every setting.
   */
  import { tick } from 'svelte';
  import { seededRng } from '../../lib/m18/engine/rng';
  import { VOCAB } from '../../lib/m18/text';
  import Letter from '../m14/Letter.svelte';
  import LetterBars from '../m14/LetterBars.svelte';
  import Page from '../m14/Page.svelte';
  import { NAMES, after, percent, ranked, temper } from '../m14/letters';
  import { pick } from './chance';
  import { idOf } from '../m14/letter-pairs';

  interface Props {
    /**
     * write        one letter after another, each from the row of the one before
     * temperature  a few lines, and one slider
     * knobs        the same, and a second slider that cuts off the tail
     */
    show?: 'write' | 'temperature' | 'knobs';
  }
  let { show = 'knobs' }: Props = $props();

  const START = idOf('\n');
  const rows = VOCAB.split('').map((_, id) => after(id));

  // write
  let dice = seededRng('tinker');
  let written = $state<number[]>([]);
  let sheet = $state<HTMLElement>();
  /** The letter the last one was picked after, and the last one. */
  const from = $derived(written.at(-2) ?? START);
  const picked = $derived(written.at(-1) ?? -1);

  function writeMore(times: number): void {
    const next = [...written];
    for (let i = 0; i < times; i++) next.push(pick(rows[next.at(-1) ?? START], dice()));
    written = next;
    void tick().then(() => sheet?.scrollTo(0, sheet.scrollHeight));
  }
  function startOver(): void {
    dice = seededRng('tinker');
    written = [];
  }

  // temperature and knobs
  const LENGTH = 190;
  const T = idOf('t');
  const byCount = ranked(rows[T]);
  let temperature = $state(1);
  /** The last stop on the slider keeps them all. */
  const ALL = 21;
  let keep = $state(ALL);
  const tempered = $derived(rows.map((row) => temper(row, temperature, keep === ALL ? VOCAB.length : keep)));
  const text = $derived.by(() => {
    const roll = seededRng('tinker');
    const ids = [idOf('T')];
    while (ids.length < LENGTH) ids.push(pick(tempered[ids[ids.length - 1]], roll()));
    return ids;
  });
  const letters = $derived(show === 'write' ? written : text);
</script>

<div class="widget">
  <p class="try">
    {#if show === 'write'}
      Press "Next letter" a few times and watch where each letter comes from. Then let it run.
    {:else if show === 'temperature'}
      Turn the temperature all the way down, then all the way up. Read what it writes.
    {:else}
      Slide the temperature, and then <span class="together">top-k</span>. What happens to the bars, and what happens to the writing?
    {/if}
  </p>

  <Page bind:sheet>
    {#each letters as id, i (i)}<span class={{ now: show === 'write' && i === letters.length - 1, break: id === START }}>{id === START && show === 'write' ? '↵\n' : VOCAB[id]}</span>{:else}<i>An empty page.</i>{/each}
  </Page>

  {#if show === 'write'}
    <p class="says" role="status">
      {#if written.length === 0}
        These are the letters a line can start with. The taller the bar, the more often it does.
      {:else}
        After <Letter is={VOCAB[from]} /> it picked <Letter is={VOCAB[picked]} />, which had a chance of {percent(rows[from][picked])}.
      {/if}
    </p>
    <LetterBars chances={rows[from]} {picked} top={Math.max(...rows[from])} label="What comes after {NAMES[VOCAB[from]] ?? VOCAB[from]}" />
    <div class="buttons">
      <button type="button" class="button plain" onclick={() => writeMore(1)}>Next letter</button>
      <button type="button" class="button plain" onclick={() => writeMore(200)}>Write 200 more</button>
      <button type="button" class="button quiet" disabled={written.length === 0} onclick={startOver}>Start over</button>
    </div>
  {:else}
    <p class="says" role="status">
      After <Letter is="t" />, the chance of an <Letter is="h" /> is {percent(tempered[T][idOf('h')])}.
      {#if temperature !== 1 || keep < ALL}It was counted at {percent(rows[T][idOf('h')])}, and that's the dashed outline.{/if}
    </p>
    <LetterBars chances={tempered[T]} outline={rows[T]} order={byCount} label="What comes after t" />
    <div class="knobs">
      <label>
        <span>Temperature <span class="value">{temperature.toFixed(1)}</span></span>
        <input type="range" min="0.1" max="3" step="0.1" bind:value={temperature} />
      </label>
      {#if show === 'knobs'}
        <label>
          <span>Top-k <span class="value">{keep === ALL ? 'off' : keep}</span></span>
          <input type="range" min="1" max={ALL} bind:value={keep} aria-valuetext={keep === ALL ? 'off' : `the ${keep} likeliest`} />
        </label>
      {/if}
      <button type="button" class="button quiet" disabled={temperature === 1 && keep === ALL} onclick={() => ([temperature, keep] = [1, ALL])}>Reset</button>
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
  .widget > :global(*) { min-width: 0; }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }
  i { font-family: var(--font-body); font-style: normal; font-size: 1rem; color: var(--site-fg-muted); }
  .break { color: var(--site-fg-muted); }
  .now { border-radius: 3px; background: var(--ink-orange-text); color: var(--on-ink); box-shadow: 0 0 0 1px var(--ink-orange-text); }
  .says { min-height: 1.6em; }
  .together { white-space: nowrap; }
  .buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem; }
  .knobs { display: flex; flex-wrap: wrap; align-items: end; gap: 0.5rem 1.75rem; }
  .knobs label { display: grid; flex: 1 1 13rem; font-weight: 600; }
  .knobs label > span { display: flex; justify-content: space-between; }
  .value { font-weight: 400; font-variant-numeric: tabular-nums; }
  @media (max-width: 560px) {
    .says { min-height: 3.2em; }
  }
</style>
