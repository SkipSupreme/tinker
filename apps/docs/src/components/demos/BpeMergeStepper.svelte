<script lang="ts">
  /**
   * Byte-pair encoding on five words. Watch it glue the pair of neighbors that comes up
   * most, pick the pairs yourself, or send a new word down the finished list.
   */
  import { untrack } from 'svelte';
  import { celebrateCorrect, shake } from '../../lib/celebrate';
  import { countPairs, glueAll, ranked, replay, spell, timesIn, train, type Pair, type Word } from './bpe';

  interface Props {
    /**
     * watch  the counts are there to see, and a button glues the top pair
     * pick   the learner does the counting
     * cut    a new word goes down the finished list
     */
    show?: 'watch' | 'pick' | 'cut';
  }
  let { show = 'watch' }: Props = $props();

  /** The first five are from the Hugging Face course. In the others, counting only once leads you wrong straight away. */
  const start = untrack(() => spell(show === 'pick' ? { the: 8, then: 3, that: 5, hat: 4, hen: 2 } : { hug: 10, pug: 5, pun: 12, bun: 4, hugs: 5 }));
  const merges = train(start, untrack(() => (show === 'pick' ? 5 : Infinity)));
  const letters = [...new Set(start.flatMap(({ tokens }) => tokens))].sort();

  // watch and pick
  let done = $state(0);
  let looked = $state<Pair | null>(null);
  /** What the learner picked last, with where it was found before anything was glued. */
  let picked = $state.raw<{ pair: Pair; where: Found[]; isRight: boolean } | null>(null);
  let board = $state<HTMLElement>();
  const words = $derived(merges.slice(0, done).reduce((now, merge) => glueAll(now, merge), start));
  const pairs = $derived(countPairs(words));
  const top = $derived(merges[done] as Pair | undefined);
  const lit = $derived(show === 'watch' ? (looked ?? top) : looked);
  const list = $derived([...letters, ...merges.slice(0, done).map(({ a, b }) => a + b)]);

  interface Found {
    word: string;
    times: number;
  }
  const find = (pair: Pair, among: readonly Word[]): Found[] =>
    among.map(({ tokens, times }) => ({ word: tokens.join(''), times: times * timesIn(tokens, pair) })).filter(({ times }) => times > 0);
  /** Is this token half of the pair? */
  const isHalf = (tokens: readonly string[], i: number, pair: Pair | null | undefined): boolean =>
    !!pair && ((tokens[i] === pair.a && tokens[i + 1] === pair.b) || (tokens[i] === pair.b && tokens[i - 1] === pair.a));

  function go(to: number): void {
    done = to;
    looked = null;
    picked = null;
  }
  function pick(pair: Pair, button: HTMLElement): void {
    const where = find(pair, words);
    const isRight = pair.a === top?.a && pair.b === top.b;
    if (isRight) {
      if (board) celebrateCorrect(board);
      go(done + 1);
    } else {
      shake(button);
      looked = pair;
    }
    picked = { pair, where, isRight };
  }

  // cut
  let typed = $state('bugs');
  const word = $derived(typed.toLowerCase().replace(/[^a-z]/g, ''));
  const passes = $derived(replay(word, merges));
  /** Every merge, what the word looks like after it, and whether it found anything to glue. */
  const rows = $derived(merges.map(({ a, b }, i) => ({ a, b, tokens: passes[i], isUsed: passes[i].length < (passes[i - 1] ?? [...word]).length })));
  const result = $derived(passes.at(-1) ?? []);
  const strangers = $derived([...new Set(result.filter((token) => token.length === 1 && !letters.includes(token)))]);
</script>

{#snippet token(name: string, is = '')}<b class={['token', is]}>{name}</b>{/snippet}

<!-- "u g comes up 20 times, 10 of them in hug, 5 in pug and 5 in hugs." -->
{#snippet counted({ a, b, times }: Pair, where: readonly Found[])}
  <b class="name">{a} {b}</b> comes up {times} times,
  {#if where.length === 1}always in <i>{where[0].word}</i>.{:else}{#each where as { word, times }, i (word)}{i === 0 ? '' : i < where.length - 1 ? ', ' : ' and '}{times}{i === 0 ? ' of them' : ''} in <i>{word}</i>{/each}.{/if}
{/snippet}

<div class="widget">
  <p class="try">
    {#if show === 'watch'}
      Press the button a few times. Which pair does it glue, and what happens to the others?
    {:else if show === 'pick'}
      Now you do it. Which pair of neighbors comes up most often?
    {:else}
      Type a word made of {letters.slice(0, -1).join(', ')} and {letters.at(-1)}. Then try <i>mug</i>.
    {/if}
  </p>

  {#if show === 'cut'}
    <input type="text" bind:value={typed} maxlength="10" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="A word to cut" />
    <table>
      <tbody>
        <tr><td></td><th scope="row">letters</th><td>{#each word as letter, i (i)}{@render token(letter)}{/each}</td></tr>
        {#each rows as { a, b, tokens, isUsed }, i (i)}
          <tr class={{ idle: !isUsed }}>
            <td>{i + 1}</td>
            <th scope="row">{a} + {b}</th>
            <td>{#if isUsed}{#each tokens as name, k (k)}{@render token(name, name === a + b ? 'new' : '')}{/each}{:else}not in there{/if}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="says" role="status">
      {#if word}
        So <i>{word}</i> is <strong>{result.length} {result.length === 1 ? 'token' : 'tokens'}</strong>: <span class="result">{#each result as name, i (i)}{@render token(name, name.length === 1 && !letters.includes(name) ? 'none' : '')}{/each}.</span>
        {#if strangers.length > 0}The five words had no {strangers.join(' or ')} in them, so there's no number for it.{/if}
      {:else}
        Type a few letters.
      {/if}
    </p>
  {:else}
    <div class={['board', { tall: show === 'watch' }]} bind:this={board}>
      <ul class="words" aria-label="The words, and how often each comes up">
        {#each words as { tokens, times }, w (w)}
          <li><span class="times">{times} ×</span><span>{#each tokens as name, i (i)}{@render token(name, isHalf(tokens, i, lit) ? 'lit' : '')}{/each}</span></li>
        {/each}
      </ul>

      {#if !top}
        <p class="over">{show === 'watch' ? 'Every word is one token now, so there are no neighbors left to glue.' : "th, the, at, that, hat. You've built a small tokenizer."}</p>
      {:else if show === 'watch'}
        <div class="pairs" role="group" aria-label="How often each pair comes up">
          {#each ranked(pairs) as pair (`${pair.a} ${pair.b}`)}
            <button type="button" class="pair" aria-pressed={lit?.a === pair.a && lit.b === pair.b} onclick={() => (looked = pair)}>
              <b>{pair.a} {pair.b}</b>
              <span class="track"><i style:width="{(100 * pair.times) / top.times}%"></i></span>
              <span class="times">{pair.times}</span>
            </button>
          {/each}
        </div>
      {:else}
        <div class="picks" role="group" aria-label="The pairs">
          {#each pairs as pair (`${pair.a} ${pair.b}`)}
            <button type="button" class="pick" onclick={(e) => pick(pair, e.currentTarget)}>{pair.a} {pair.b}</button>
          {/each}
        </div>
      {/if}
    </div>

    <p class={['says', { long: show === 'pick' }]} role="status">
      {#if picked}
        {picked.isRight ? 'Right.' : ''} {@render counted(picked.pair, picked.where)}
        {#if !picked.isRight}There's a pair that comes up more often.{:else if top}Now count again.{:else}A computer does it the same way.{/if}
      {:else if show === 'pick'}
        A word that comes up 8 times counts 8 times.
      {:else if lit}
        {@render counted(lit, find(lit, words))}
      {/if}
    </p>

    <div class="buttons">
      {#if show === 'watch'}
        <button type="button" class="button plain" disabled={!top} onclick={() => go(done + 1)}>{top ? `Glue ${top.a} and ${top.b}` : 'Nothing left'}</button>
        <button type="button" class="button quiet" disabled={done === 0} onclick={() => go(done - 1)}>Take the last one apart</button>
      {/if}
      <button type="button" class="button quiet" disabled={done === 0 && !picked} onclick={() => go(0)}>Start over</button>
    </div>

    <!-- Below the buttons, because it grows. -->
    <div>
      <p class="caption">What it knows so far, with the numbers it gives them</p>
      <p class="list">{#each list as name, i (name)}<span class={{ glued: i >= letters.length }}><b>{name}</b><small>{i}</small></span>{/each}</p>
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
  .widget > * { min-width: 0; }
  p, ul { margin: 0; padding: 0; }
  .try { font-weight: 600; line-height: 1.5; }

  .token {
    display: inline-block;
    min-width: 1.5em;
    margin-right: 0.25em;
    padding: 0 0.35em;
    border-bottom: 2px solid var(--ink-sea);
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, var(--ink-sea) 14%, transparent);
    font-family: var(--font-mono);
    font-weight: 600;
    text-align: center;
  }
  .lit, .new { border-color: var(--ink-sun); background: color-mix(in srgb, var(--ink-sun) 38%, transparent); }
  .none { border-bottom: 2px dashed var(--ink-red); background: color-mix(in srgb, var(--ink-red) 12%, transparent); color: var(--ink-red-text); }

  .board {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    align-items: start;
    gap: 1rem 2rem;
    min-height: 17.5rem;
    padding: 1rem;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .words { display: grid; gap: 0.6rem; list-style: none; font-size: 1.125rem; }
  .words li { display: grid; grid-template-columns: 3rem minmax(0, 1fr); align-items: baseline; }
  .times { font-size: 1rem; font-variant-numeric: tabular-nums; }

  .pairs { display: grid; gap: 0.15rem; }
  .pair {
    display: grid;
    grid-template-columns: 5rem minmax(0, 1fr) 2rem;
    align-items: center;
    gap: 0.6rem;
    padding: 0.3rem 0.5rem;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--site-fg);
    text-align: left;
    cursor: pointer;
  }
  .pair:hover { background: color-mix(in srgb, var(--site-fg) 6%, transparent); }
  .pair[aria-pressed='true'] { background: color-mix(in srgb, var(--ink-sun) 24%, transparent); }
  .pair b, .pick, .name { font-family: var(--font-mono); }
  .pair .times { text-align: right; }
  .track { height: 0.9rem; border-radius: 3px; background: color-mix(in srgb, var(--site-fg) 7%, transparent); }
  .track i { display: block; height: 100%; border-radius: 3px; background: var(--ink-sea); }

  .picks { display: flex; flex-wrap: wrap; gap: 0.6rem; }
  .pick {
    min-width: 4.5rem;
    min-height: 44px;
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-size: 1.0625rem;
    font-weight: 600;
    cursor: pointer;
  }
  .pick:hover { border-color: var(--river); }
  .over { font-weight: 600; }

  .says { min-height: 1.5em; line-height: 1.5; }
  .says.long { min-height: 3em; }
  .says .token { margin-right: 0.2em; }
  .says .token:last-of-type { margin-right: 0; }
  /* Goes to the next line in one piece, if it fits there. */
  .result { display: inline-block; }
  .caption { margin-bottom: 0.3rem; font-size: 0.9rem; color: var(--site-fg-muted); }
  .list { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .list span { display: grid; justify-items: center; min-width: 2rem; padding: 0.1rem 0.4rem; border-radius: var(--radius-sm); background: color-mix(in srgb, var(--site-fg) 6%, transparent); }
  .list .glued { background: color-mix(in srgb, var(--ink-sea) 14%, transparent); }
  .list b { font-family: var(--font-mono); }
  .list small { font-size: 0.75rem; font-variant-numeric: tabular-nums; }
  .buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem; }

  input {
    width: 100%;
    max-width: 16rem;
    min-height: 48px;
    padding: 0.5rem 0.75rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--input-bg);
    color: var(--site-fg);
    font-family: var(--font-mono);
    font-size: 1.125rem;
  }
  table { display: table; width: 100%; margin: 0; border-collapse: collapse; }
  td, th { padding: 0.4rem 0.5rem; border-bottom: 1px solid var(--demo-card-border); font-weight: 400; text-align: left; }
  td:first-child { width: 2rem; font-variant-numeric: tabular-nums; }
  th { width: 8.5rem; }
  tr:not(:first-child) th { font-family: var(--font-mono); font-weight: 600; }
  .idle td, .idle th { color: var(--site-fg-muted); font-weight: 400; }

  @media (max-width: 640px) {
    /* As tall as the first round, which has the most pairs, so that the button stays under the thumb. */
    .board { grid-template-columns: minmax(0, 1fr); gap: 1.25rem; min-height: 26.5rem; }
    .board.tall { min-height: 34.25rem; }
    .pair { grid-template-columns: 3.5rem minmax(0, 1fr) 1.75rem; min-height: 44px; }
    .says { min-height: 4.5em; }
    .says.long { min-height: 6em; }
    td, th { padding-inline: 0.3rem; }
    td:first-child { width: 1.4rem; }
    th { width: 5.25rem; }
    tr:not(:first-child) th { word-spacing: -0.25em; }
  }
</style>
