<script lang="ts">
  /**
   * A trained recurrent network reads what you type. Every letter gets its own column, with
   * the 64 numbers the network remembers at that point, and one column is picked to see
   * what it expects next. Next to it, what a table of pairs would say.
   */
  import { Tex } from 'svelte-mafs';
  import { VOCAB, encode, nameOf } from '../../lib/m18/text';
  import Letter from '../m14/Letter.svelte';
  import LetterBars from '../m14/LetterBars.svelte';
  import { after, ranked } from '../m14/letters';
  import { guess, readAll } from '../m14/rnn';

  let typed = $state('though');
  const ids = $derived(encode(typed));
  const memories = $derived(readAll(ids));

  let width = $state(690);
  /** It reads all of it, and the last letters get a column, as many as fit. */
  const first = $derived(Math.max(0, ids.length - Math.max(6, Math.floor(width / 40))));

  let wanted = $state(Infinity);
  const at = $derived(Math.max(first, Math.min(ids.length - 1, wanted)));
  const chances = $derived(ids.length ? guess(memories[at]) : []);
  const pairs = $derived(ids.length ? after(ids[at]) : []);

  function type(event: Event & { currentTarget: HTMLInputElement }): void {
    typed = event.currentTarget.value;
    // Whatever was typed last is what you want to know about.
    wanted = Infinity;
  }
</script>

<div class="widget">
  <p class="try">Press the first <b>h</b>, and then the last one. A table of pairs expects the same after both. What does the network expect? Then type something of your own.</p>
  <label class="type">Your text <input type="text" value={typed} oninput={type} maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" /></label>

  {#if ids.length}
    <div class="chain" bind:clientWidth={width} style:--columns={ids.length - first}>
      {#each ids.slice(first) as id, i (first + i)}
        <button type="button" class={{ on: first + i === at }} aria-pressed={first + i === at} aria-label="After {nameOf(id)}, letter {first + i + 1}" onclick={() => (wanted = first + i)}>
          <span class="memory" aria-hidden="true">{#each memories[first + i] as value, j (j)}<i class={{ below: value < 0 }} style:--much="{Math.round(100 * Math.abs(value))}%"></i>{/each}</span>
          <b>{nameOf(id)}</b>
        </button>
      {/each}
    </div>
    <p>The 64 boxes above a letter are everything the network knows at that point. Blue is above 0, and red is below. It worked out the picked ones like this:</p>
    <p class="how"><Tex math={`h_{${at + 1}} = \\tanh(x_{${at + 1}} \\, @ \\, W_x + h_{${at}} \\, @ \\, W_h + b)`} /></p>
    <p role="status">What it expects next is in red. The dashed outlines are the table of pairs, which only knows that the last letter was <Letter is={VOCAB[ids[at]]} />.</p>
    <LetterBars {chances} outline={pairs} order={ranked(chances)} top={Math.max(0.5, ...chances, ...pairs)} ink="red" label="What the network expects after {nameOf(ids[at])}, letter {at + 1}" />
  {:else}
    <p role="status">Type a letter to get it started.</p>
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
  .type { display: grid; gap: 0.3rem; font-weight: 600; }
  .type input {
    min-width: 0;
    min-height: 48px;
    padding: 0.5rem 0.75rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--input-bg);
    color: var(--site-fg);
    font: 400 1.125rem var(--font-mono);
  }

  .chain { display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 3.4rem)); justify-content: center; padding: 0.6rem 0.4rem; border-radius: var(--radius-lg); background: var(--demo-stage); }
  .chain button { position: relative; display: grid; gap: 0.35rem; justify-items: center; padding: 0.3rem 0.2rem; border: 2px solid transparent; border-radius: var(--radius-md); background: none; color: inherit; cursor: pointer; }
  .chain .on { border-color: var(--ink-orange); background: color-mix(in srgb, var(--ink-orange) 10%, transparent); }
  .memory { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1px; width: 100%; max-width: 2.6rem; }
  .memory i { aspect-ratio: 1; border-radius: 1px; background: color-mix(in srgb, var(--ink-sea) var(--much), transparent); }
  .memory .below { background: color-mix(in srgb, var(--ink-red) var(--much), transparent); }
  /* The memory goes on to the next letter. */
  .chain button + button::before { content: ''; position: absolute; top: calc(50% - 1rem); left: -0.3rem; border: 0.3rem solid transparent; border-left-color: var(--site-fg-muted); border-right-width: 0; }
  .chain b { font-family: var(--font-mono); font-size: 1.125rem; font-weight: 400; }
  .chain .on b { font-weight: 700; }
  .try b { font-family: var(--font-mono); }
  .how { text-align: center; }
</style>
