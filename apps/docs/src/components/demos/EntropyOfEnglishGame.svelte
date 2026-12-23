<script lang="ts">
  /**
   * The game Claude Shannon measured English with, in 1951. Guess the next
   * letter until you get it, and count your guesses. The sentence and the other
   * player's counts come from his paper.
   */
  import { tick } from 'svelte';
  import { celebrateCorrect } from '../../lib/celebrate';
  import { entropy } from './surprise';

  const SENTENCE = [...'THERE IS NO REVERSE ON A MOTORCYCLE'];
  /** From "Prediction and Entropy of Printed English", as far as this part of the sentence goes. */
  const THEIRS = [1, 1, 1, 5, 1, 1, 2, 1, 1, 2, 1, 1, 15, 1, 17, 1, 1, 1, 2, 1, 3, 2, 1, 2, 2, 7, 1, 1, 1, 1, 4, 1, 1, 1, 1];
  const SYMBOLS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ '];
  /** Most common first, counted in tiny Shakespeare. */
  const COMMON = [...' ETOAIHSRNLDUMYWCFGBPKVJQXZ'];

  /** How many guesses each letter took so far. */
  let counts = $state<number[]>([]);
  /** The wrong guesses at the letter you're on. */
  let tried = $state<string[]>([]);
  let said = $state('');
  let hasStopped = $state(false);
  let board: HTMLDivElement;
  let box = $state<HTMLInputElement>();

  const next = $derived<string | undefined>(SENTENCE[counts.length]);
  const isDone = $derived(hasStopped || next === undefined);
  /** With fewer letters than this, the bits say more about luck than about you. */
  const ENOUGH = 10;

  const nameOf = (symbol: string): string => (symbol === ' ' ? 'a space' : symbol);

  function guess(symbol: string): void {
    if (isDone || !SYMBOLS.includes(symbol) || tried.includes(symbol)) return;
    if (symbol !== next) {
      tried.push(symbol);
      said = `Not ${nameOf(symbol)}.`;
      return;
    }
    const took = tried.length + 1;
    said = took === 1 ? `${nameOf(symbol)[0].toUpperCase()}${nameOf(symbol).slice(1)}, first time.` : `It was ${nameOf(symbol)}. That took ${took} guesses.`;
    counts.push(took);
    tried = [];
    if (counts.length === SENTENCE.length) celebrateCorrect(board);
  }

  async function type(event: Event & { currentTarget: HTMLInputElement }): Promise<void> {
    const letter = event.currentTarget.value.slice(-1).toUpperCase();
    event.currentTarget.value = '';
    guess(letter);
    // A right guess moves the box one place along, and that's a new box.
    await tick();
    box?.focus({ preventScroll: true });
  }

  /** Goes on guessing, the most common letter first. Every guess counts, the way yours do. */
  function finishLetter(): void {
    const at = counts.length;
    for (const symbol of COMMON) if (counts.length === at) guess(symbol);
  }

  function startOver(): void {
    counts = [];
    tried = [];
    said = '';
    hasStopped = false;
  }

  /** The entropy of the guess counts, in bits. Shannon showed the letters can't have more than this. */
  function bitsOf(guesses: readonly number[]): number {
    const times = new Map<number, number>();
    for (const n of guesses) times.set(n, (times.get(n) ?? 0) + 1);
    return entropy([...times.values()].map((n) => n / guesses.length));
  }
  const firstTime = (guesses: readonly number[]): number => guesses.filter((n) => n === 1).length;

  const theirs = $derived(THEIRS.slice(0, counts.length));
  const MOST = Math.log2(SYMBOLS.length);
  const bars = $derived([
    { name: '27 equal chances', from: 0, to: MOST, says: MOST.toFixed(2), ink: 'var(--site-fg-muted)' },
    { name: 'you', from: 0, to: bitsOf(counts), says: bitsOf(counts).toFixed(2), ink: 'var(--ink-orange)' },
    { name: '1951, same letters', from: 0, to: bitsOf(theirs), says: bitsOf(theirs).toFixed(2), ink: 'var(--ink-sea)' },
    { name: "Shannon's answer", from: 0.6, to: 1.3, says: '0.6 to 1.3', ink: 'var(--ink-teal)' },
  ]);
</script>

<div class="widget">
  <p class="try">What's the next letter? Click it, or type it in the box. How many guesses does each one take you?</p>

  <div class="board" bind:this={board}>
    <span class="cell names" aria-hidden="true"><b></b><span class="you">you</span><span class="them">1951</span></span>
    {#each SENTENCE as symbol, i (i)}
      <span class="cell" aria-hidden={i === counts.length && !isDone ? undefined : 'true'}>
        {#if i < counts.length}
          <b>{symbol === ' ' ? '␣' : symbol}</b><span class="you">{counts[i]}</span><span class="them">{THEIRS[i]}</span>
        {:else if i === counts.length && !isDone}
          <input
            bind:this={box}
            oninput={type}
            inputmode="none"
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
            aria-label="Letter {i + 1} of {SENTENCE.length}. Before it: {SENTENCE.slice(0, i).join('') || 'nothing'}"
          />
          <span class="you">{tried.length || ''}</span>
        {:else}
          <i></i>
        {/if}
      </span>
    {/each}
  </div>

  {#if isDone}
    <dl class="bars">
      {#each bars as bar (bar.name)}
        <dt>{bar.name}</dt>
        <dd>{bar.says} bits</dd>
        <dd class="track"><i style:left="{(100 * bar.from) / MOST}%" style:width="{(100 * (bar.to - bar.from)) / MOST}%" style:background={bar.ink}></i></dd>
      {/each}
    </dl>
  {:else}
    <div class="keys">
      {#each SYMBOLS as symbol (symbol)}
        <button type="button" class={['key', { space: symbol === ' ' }]} disabled={tried.includes(symbol)} onclick={() => guess(symbol)}>{symbol === ' ' ? 'space' : symbol}</button>
      {/each}
    </div>
  {/if}

  <div class="bottom">
    <p class="says" role="status">
      {#if isDone}
        You got {firstTime(counts)} of {counts.length} on the first guess. The guesser in 1951 got {firstTime(theirs)}.
      {:else}
        {said || `There are ${SENTENCE.length}, counting the spaces.`}
      {/if}
    </p>
    {#if !isDone}
      <button type="button" class="button quiet" onclick={finishLetter}>Get this one for me</button>
      <button type="button" class="button quiet" disabled={counts.length < ENOUGH} onclick={() => (hasStopped = true)}>Stop and count</button>
    {/if}
    <button type="button" class="button quiet" disabled={!counts.length && !tried.length} onclick={startOver}>Start over</button>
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
  .widget > * { min-width: 0; }
  p { margin: 0; }
  .try { font-weight: 600; line-height: 1.5; }

  .board {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(1.6rem, 1fr));
    gap: 0.5rem 0;
    padding: 0.75rem;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
  }
  .cell {
    display: grid;
    grid-template-rows: 1.7rem 1rem 1rem;
    justify-items: center;
    align-items: center;
    font-size: 0.8125rem;
    font-variant-numeric: tabular-nums;
  }
  .cell b { font-family: var(--font-mono); font-size: 1.0625rem; font-weight: 600; }
  .cell i { align-self: end; width: 0.9rem; height: 2px; margin-bottom: 0.2rem; background: var(--input-border); }
  .cell input {
    width: 1.5rem;
    height: 1.7rem;
    padding: 0;
    border: 2px solid var(--ink-orange);
    border-radius: var(--radius-sm);
    background: var(--demo-card);
    color: var(--site-fg);
    text-align: center;
  }
  .names { grid-column: span 2; justify-items: start; }
  .you { color: var(--ink-orange-text); font-weight: 600; }
  .them { color: var(--ink-sea-text); }

  /* 26 letters and a double-width space fill two rows of 14, or four of 7. */
  .keys { display: grid; grid-template-columns: repeat(14, minmax(0, 1fr)); gap: 0.3rem; }
  .key {
    min-height: 44px;
    padding: 0;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-sm);
    background: var(--demo-card);
    color: var(--site-fg);
    font-family: var(--font-mono);
    font-size: 1rem;
    font-weight: 600;
    cursor: pointer;
  }
  .key:disabled { opacity: 0.35; cursor: default; }
  .space { grid-column: span 2; }

  .bars { display: grid; grid-template-columns: max-content minmax(0, 1fr) max-content; grid-auto-flow: dense; align-items: center; gap: 0.4rem 1rem; margin: 0; font-variant-numeric: tabular-nums; }
  .bars dd { grid-column: 3; margin: 0; }
  .bars .track { position: relative; grid-column: 2; height: 1rem; border-radius: var(--radius-sm); background: color-mix(in srgb, var(--site-fg) 7%, transparent); }
  .track i { position: absolute; height: 100%; border-radius: var(--radius-sm); }

  .bottom { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.25rem 1.25rem; }
  .says { flex: 1 0 100%; }

  @media (max-width: 560px) {
    .keys { grid-template-columns: repeat(7, minmax(0, 1fr)); }
    .bars { grid-template-columns: minmax(0, 1fr) max-content; }
    .bars dd { grid-column: 2; }
    .bars .track { grid-column: 1 / -1; margin-bottom: 0.4rem; }
  }
</style>
