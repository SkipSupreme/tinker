<script lang="ts">
  /**
   * The space after a word of four letters looks back at them. Real numbers
   * from block 1, head 1 of the trained model. Without positions it can't tell
   * "stop" from "pots", because it adds up the same five things.
   */
  import { celebrateCorrect } from '../../lib/celebrate';
  import { blend } from './attention';
  import real from './attention-real.json';
  import { softmax } from './surprise';

  const { bare, placed, space } = real.stop;
  const LETTERS = ['s', 't', 'o', 'p'];
  const WORDS = ['spot', 'pots', 'tops', 'opts', 'post'];
  const STOP = [0, 1, 2, 3];

  let order = $state([...STOP]);
  let hasPlaces = $state(false);
  let held = $state<number | null>(null);
  let found = $state<string[]>([]);
  let tiles: HTMLDivElement;

  const word = $derived(order.map((letter) => LETTERS[letter]).join(''));

  /** What the space gets when it looks back at these letters, and how it splits its attention. */
  function look(letters: readonly number[]): { shares: number[]; answer: number[] } {
    const seen = hasPlaces ? [...letters.map((letter, place) => placed[letter][place]), space] : [...letters.map((letter) => bare[letter]), bare[4]];
    const shares = softmax(seen.map(({ score }) => score));
    return { shares, answer: blend(shares, seen.map(({ value }) => value)) };
  }
  const now = $derived(look(order));
  const first = $derived(look(STOP));
  const isSame = $derived(now.answer.every((x, i) => Math.abs(x - first.answer[i]) < 1e-9));

  function press(place: number): void {
    if (held === null) {
      held = place;
      return;
    }
    const next = [...order];
    [next[held], next[place]] = [next[place], next[held]];
    order = next;
    held = null;
    if (!WORDS.includes(word) || found.includes(word)) return;
    found.push(word);
    if (found.length === WORDS.length) celebrateCorrect(tiles);
  }

  /** No number in any of the answers gets past 0.56, so the bars go to 0.6. No share gets past 46%, so theirs go to 50%. */
  const height = (x: number): number => (50 * Math.min(0.6, Math.abs(x))) / 0.6;
</script>

<div class="widget">
  <p class="try">Tap two letters to swap them. Which order makes the space's answer change?</p>

  <div class="tiles" bind:this={tiles}>
    {#each order as letter, place (letter)}
      <div class="tile">
        <button type="button" aria-pressed={held === place} aria-label={held === null || held === place ? `Pick up ${LETTERS[letter]}` : `Swap with ${LETTERS[letter]}`} onclick={() => press(place)}>{LETTERS[letter]}</button>
        <span class="bar"><i style:height="{200 * now.shares[place]}%"></i></span>
        <span>{Math.round(100 * now.shares[place])}%</span>
      </div>
    {/each}
    <div class="tile">
      <span class="space" role="img" aria-label="The space, which is asking">␣</span>
      <span class="bar"><i style:height="{200 * now.shares[4]}%"></i></span>
      <span>{Math.round(100 * now.shares[4])}%</span>
    </div>
  </div>

  <div class="row" role="group" aria-label="Positions">
    <button type="button" class="pill" aria-pressed={!hasPlaces} onclick={() => (hasPlaces = false)}>Without positions</button>
    <button type="button" class="pill" aria-pressed={hasPlaces} onclick={() => (hasPlaces = true)}>With positions</button>
  </div>

  <div>
    <p class="caption">The space's answer, 16 numbers. The flat lines are what it got after <span class="word">stop</span>.</p>
    <div class="answer" aria-hidden="true">
      {#each now.answer as x, i (i)}
        <div>
          <i class="number" style:height="{height(x)}%" style:bottom={x < 0 ? 'auto' : '50%'} style:top={x < 0 ? '50%' : 'auto'}></i>
          <i class="mark" style:top="{50 - Math.sign(first.answer[i]) * height(first.answer[i])}%"></i>
        </div>
      {/each}
    </div>
  </div>

  <p class="says" role="status">
    {#if word === 'stop'}
      After <span class="word">stop</span>, this is what the space gets.
    {:else if isSame}
      After <span class="word">{word}</span> it's the same 16 numbers.
    {:else}
      After <span class="word">{word}</span> it's a different answer.
    {/if}
  </p>

  <ul class="goals">
    {#each WORDS as goal (goal)}
      <li class={{ met: found.includes(goal) }}><span class="check" aria-hidden="true">{found.includes(goal) ? '✓' : ''}</span><span class="word">{goal}</span><span class="sr-only">{found.includes(goal) ? ', done' : ', not yet'}</span></li>
    {/each}
  </ul>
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
  .word { font-family: var(--font-mono); }

  .tiles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.5rem; }
  .tile { display: grid; justify-items: center; gap: 0.35rem; font-variant-numeric: tabular-nums; }
  .tile button, .space {
    display: grid;
    place-items: center;
    width: 100%;
    height: 3.25rem;
    border: 1.5px solid var(--ink-orange);
    border-radius: var(--radius-lg);
    background: var(--demo-card);
    color: var(--site-fg);
    font-family: var(--font-mono);
    font-weight: 700;
    font-size: 1.375rem;
  }
  .tile button { cursor: pointer; }
  .tile button:hover { background: color-mix(in srgb, var(--ink-orange) 12%, var(--demo-card)); }
  .tile button[aria-pressed='true'] { background: var(--ink-orange-text); color: var(--on-ink); }
  .space { border-color: transparent; background: var(--site-surface); }
  .bar { position: relative; width: 100%; height: 4.5rem; border-radius: var(--radius-sm); background: var(--demo-stage); }
  .bar i { position: absolute; inset: auto 0 0; border-radius: var(--radius-sm); background: var(--ink-sea); }

  .row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .pill {
    padding: 0.4rem 0.9rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    cursor: pointer;
  }
  .pill:hover { border-color: var(--river); }
  .pill[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  .caption { margin-bottom: 0.35rem; }
  .answer {
    display: grid;
    grid-template-columns: repeat(16, minmax(0, 1fr));
    gap: 2px;
    height: 7.5rem;
    padding: 0 0.5rem;
    border-radius: var(--radius-lg);
    background: linear-gradient(var(--site-border) 0 0) center / 100% 1px no-repeat var(--demo-stage);
  }
  .answer div { position: relative; }
  .number { position: absolute; inset-inline: 12%; background: var(--ink-teal); }
  .mark { position: absolute; inset-inline: 0; height: 3px; margin-top: -1.5px; background: var(--site-fg); }

  .goals {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1.25rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .goals li { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
  .check {
    display: grid;
    place-items: center;
    width: 1.35rem;
    height: 1.35rem;
    border: 1.5px solid var(--input-border);
    border-radius: 50%;
    font-size: 0.85rem;
    font-weight: 700;
  }
  .met { color: var(--ok-text); font-weight: 600; }
  .met .check { border-color: var(--ok-text); }
</style>
