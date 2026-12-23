<script lang="ts">
  /**
   * A table of which letter follows which. Either from a few words, and you can add
   * your own, or from the plays. Pick a letter, and its row of counts turns into chances.
   */
  import { untrack } from 'svelte';
  import { VOCAB, nameOf } from '../../lib/m18/text';
  import Letter from '../m14/Letter.svelte';
  import LetterGrid from '../m14/LetterGrid.svelte';
  import { NAMES, percent } from '../m14/letters';
  import { EDGE, countPairs } from './chance';
  import { COUNTS, idOf } from '../m14/letter-pairs';

  interface Props {
    /** The words to count. Without any, it's the plays. */
    corpus?: string[];
    /** The letter to start on. A dot is the edge of a word. */
    focusOnLoad?: string;
  }
  let { corpus, focusOnLoad = corpus ? 'a' : 't' }: Props = $props();

  const fromPlays = $derived(corpus === undefined);
  const letters = $derived([fromPlays ? ' ' : EDGE, ...'abcdefghijklmnopqrstuvwxyz']);
  const names = $derived(letters.map((c) => (fromPlays ? nameOf(idOf(c)) : c)));

  let words = $state(untrack(() => corpus ?? []));
  let row = $state(untrack(() => letters.indexOf(focusOnLoad === '.' ? EDGE : focusOnLoad)));
  let typed = $state('');
  const word = $derived(typed.toLowerCase().replace(/[^a-z]/g, ''));

  /** Everything that can come next, and how often it did. In the plays that includes what isn't in the picture. */
  const tables = $derived.by(() => {
    if (fromPlays) return letters.map((c) => COUNTS[idOf(c)].map((n, j) => ({ next: VOCAB[j], n })));
    const rows = countPairs(words);
    return letters.map((c) => {
      const counted = rows.get(c);
      return letters.map((next) => ({ next, n: counted?.counts[counted.letters.indexOf(next)] ?? 0 }));
    });
  });
  const totals = $derived(tables.map((cells) => cells.reduce((sum, { n }) => sum + n, 0)));
  const counts = $derived(tables.map((cells) => letters.map((c) => cells.find(({ next }) => next === c)!.n)));
  const chances = $derived(counts.map((cells, i) => cells.map((n) => (totals[i] ? n / totals[i] : 0))));

  /** Few words, so the counts are what you look at. A million letters, so the shares are. */
  const most = $derived(Math.max(1, ...counts.flat()));
  const shade = (i: number, j: number) => (fromPlays ? Math.sqrt(chances[i][j]) : counts[i][j] && 0.35 + (0.65 * counts[i][j]) / most);

  const seen = $derived(tables[row].filter(({ n }) => n > 0).sort((a, b) => b.n - a.n));
  const likeliest = $derived(seen.slice(0, seen.length > 6 ? 4 : 6));
  const more = $derived(seen.length > likeliest.length);
  const tallest = $derived(Math.max(0.01, ...chances[row]));

  function add(event: SubmitEvent): void {
    event.preventDefault();
    if (!word) return;
    words.push(word);
    typed = '';
  }
</script>

<div class="widget">
  <p class="try">
    {#if fromPlays}
      Press a letter down the side. What does Shakespeare put after it? Try <b>q</b>, and then <b>t</b>.
    {:else}
      Press a letter down the side to see what comes after it. Then add a name.
    {/if}
  </p>

  <div class="table">
    <LetterGrid
      down={names}
      along={names}
      bind:row
      {shade}
      write={fromPlays ? undefined : (i, j) => String(counts[i][j] || '')}
      label={fromPlays ? 'What follows each small letter, and the space, in the plays' : 'How often each letter follows each other letter'}
    />
    <div class="bars" style:--columns={names.length + 1} aria-hidden="true">
      {#each chances[row] as p, j (j)}<i style:grid-column={j + 2} style:height="{(100 * p) / tallest}%"></i>{/each}
    </div>
    <label class="pick">
      <span>After <b>{names[row]}</b></span>
      <input type="range" min="0" max={names.length - 1} bind:value={row} aria-label="The letter you're on" aria-valuetext={NAMES[letters[row]] ?? letters[row]} />
    </label>
  </div>

  <p class="says" role="status">
    {#if totals[row] === 0}
      No word here has a <b>{names[row]}</b> in it, so the row is empty.
    {:else}
      {#if letters[row] === EDGE}{totals[row]} words start here.{:else}<Letter is={letters[row]} first /> comes up {totals[row] === 1 ? 'once' : `${totals[row].toLocaleString('en-US')} times`}.{/if}
      Next comes
      {#each likeliest as { next, n }, i (next)}{i > 0 ? (i === likeliest.length - 1 ? ' and ' : ', ') : ''}<Letter is={next} /> {percent(n / totals[row])}{i === 0 ? ' of the time' : ''}{/each}{more ? ', and so on' : ''}.
    {/if}
  </p>

  {#if !fromPlays}
    <form onsubmit={add}>
      <label>Add a name <input type="text" bind:value={typed} maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false" /></label>
      <button class="button plain" disabled={!word}>Count it</button>
    </form>
    <p class="words">
      Counted so far: {words.join(', ')}.
      {#if words.length > corpus!.length}<button type="button" class="button quiet" onclick={() => (words = [...corpus!])}>Start over</button>{/if}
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
  .widget > * { min-width: 0; }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }

  .table { display: grid; width: 100%; max-width: 30rem; margin: 0 auto; }
  .table > :global(*) { min-width: 0; }
  /* A bar for each column of the table. */
  .bars {
    display: grid;
    grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
    align-items: end;
    height: 5rem;
    margin-bottom: 0.6rem;
    border-bottom: 1px solid var(--site-fg-muted);
  }
  .bars i { grid-row: 1; margin: 0 0.5px; border-radius: 2px 2px 0 0; background: var(--ink-sea); }
  .pick { display: grid; grid-template-columns: 4rem minmax(0, 1fr); align-items: center; gap: 0.75rem; }
  .pick input { width: 100%; }
  .says { min-height: 3.2em; }
  b { font-family: var(--font-mono); }

  form, form label { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.9rem; }
  form label { flex: 1 1 14rem; font-weight: 600; }
  form input {
    flex: 1 1 8rem;
    min-width: 0;
    min-height: 48px;
    padding: 0.5rem 0.75rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--input-bg);
    color: var(--site-fg);
    font-weight: 400;
    font-size: 1rem;
  }
  .words { overflow-wrap: anywhere; }
</style>
