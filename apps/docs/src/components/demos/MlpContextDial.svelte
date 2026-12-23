<script lang="ts">
  /**
   * What looking further back buys. A table that looks up the last few letters, with a dial
   * for how many, writes text and gets a loss. Or a small network that reads three letters,
   * next to what the table for the same three letters says.
   */
  import { onMount } from 'svelte';
  import { seededRng } from '../../lib/m18/engine/rng';
  import { VOCAB, encode, nameOf } from '../../lib/m18/text';
  import LetterBars from '../m14/LetterBars.svelte';
  import Page from '../m14/Page.svelte';
  import { ranked } from '../m14/letters';
  import { FILLED, LOSS, openPlays, whatFollows, type Plays } from '../m14/plays';
  import { layer, unpack } from '../m14/weights';
  import { WINDOW } from '../m14/window-net';
  import { pick } from './chance';
  import { softmax } from './surprise';

  interface Props {
    show?: 'table' | 'network';
  }
  let { show = 'table' }: Props = $props();

  let plays = $state.raw<Plays>();
  let failed = $state(false);
  function load(): void {
    failed = false;
    openPlays().then((text) => (plays = text), () => (failed = true));
  }
  onMount(load);

  const shares = (counts: readonly number[]): number[] => {
    const total = counts.reduce((a, b) => a + b, 0);
    return counts.map((n) => (total ? n / total : 0));
  };

  // The table
  const LENGTH = 240;
  let back = $state(1);
  let sheet = $state(1);
  const boxes = $derived(BigInt(65) ** BigInt(back + 1));

  /** Starts where somebody starts to speak. `only` marks the letters that were the only choice. */
  const written = $derived.by(() => {
    if (!plays) return [];
    const { ids, starts, places } = plays;
    const dice = seededRng(`tinker ${sheet}`);
    // Pair number 0 is two line breaks.
    const start = places[Math.floor(dice() * starts[1])];
    const text = Array.from(ids.slice(Math.max(0, start - 9), start + 1));
    const before = text.length;
    const only: boolean[] = [];
    while (only.length < LENGTH) {
      const counts = whatFollows(plays, back ? text.slice(-back) : []);
      text.push(pick(shares(counts), dice()));
      only.push(counts.filter((n) => n > 0).length === 1);
    }
    return only.map((alone, i) => ({ letter: VOCAB[text[before + i]], alone }));
  });
  const alone = $derived(written.filter((letter) => letter.alone).length);

  // The network
  const [C, W1, b1, W2, b2] = [WINDOW.C, WINDOW.W1, WINDOW.b1, WINDOW.W2, WINDOW.b2].map(unpack);
  let typed = $state('the que');
  const seen = $derived(encode(typed).slice(-3));
  const network = $derived.by(() => {
    const x = seen.flatMap((id) => C[id]);
    const h = layer(x, W1, b1[0]).map(Math.tanh);
    return softmax(layer(h, W2, b2[0]));
  });
  const counts = $derived(plays && seen.length === 3 ? whatFollows(plays, seen) : []);
  const times = $derived(counts.reduce((a, b) => a + b, 0));
  const table = $derived(shares(counts));
</script>

<div class="widget">
  {#if show === 'table'}
    <p class="try">Let the table look further back. When does it start to sound like Shakespeare? And when is it copying?</p>
    <Page>{#each written as { letter, alone }, i (i)}<span class={{ alone }}>{letter}</span>{/each}</Page>
    <div class="under">
      <p><span class="alone">Highlighted letters</span> had no competition. In the plays, nothing else ever comes next there.</p>
      <button type="button" class="button quiet" disabled={!plays} onclick={() => sheet++}>Write another</button>
    </div>

    <p class="caption">Its loss on plays it hasn't seen, by how many letters it looks back</p>
    <div class="losses" role="img" aria-label="The loss on plays it hasn't seen, for 0 to 10 letters back: {LOSS.join(', ')}">
      {#each LOSS as loss, k (k)}
        <span class={{ on: k === back }}><i style:height="{(100 * loss) / 3.7}%"><small>{loss.toFixed(2)}</small></i><b>{k}</b></span>
      {/each}
    </div>
    <input type="range" min="0" max="10" bind:value={back} aria-label="How many letters it looks back" />

    <p class="says" role="status">
      Looking <strong>{back}</strong> {back === 1 ? 'letter' : 'letters'} back, its loss on plays it hasn't seen is <strong>{LOSS[back].toFixed(2)}</strong>.
      The table has {boxes.toLocaleString('en-US')} boxes, and {FILLED[back].toLocaleString('en-US')} of them have something in them.
      {#if plays}Here, {alone} of {LENGTH} letters had no competition.{/if}
    </p>
  {:else}
    <p class="try">Type anything. Then try three letters that Shakespeare never put together.</p>
    <div>
      <label class="type">Your text <input type="text" bind:value={typed} maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" /></label>
      <div class="ideas">
        Try
        {#each ['a zeb', 'my bik', 'the que'] as idea (idea)}<button type="button" class="button quiet" onclick={() => (typed = idea)}>{idea}</button>{/each}
      </div>
    </div>
    {#if seen.length === 3}
      <p class="says" role="status">
        The network sees {#each seen as id, i (i)}<b class="seen">{nameOf(id)}</b>{/each} and nothing before that.
        {#if times > 0}
          The plays have those three together {times === 1 ? 'once' : `${times.toLocaleString('en-US')} times`}. The dashed outlines are what a table makes of that.
        {:else if plays}
          The plays never have those three together, so a table has no answer. The network has one anyway.
        {/if}
      </p>
      <LetterBars chances={network} outline={table} order={ranked(network)} top={Math.max(0.5, ...network, ...table)} ink="red" label="What the network expects next" />
    {:else}
      <p class="says" role="status">The network needs three letters to start with.</p>
    {/if}
  {/if}
  {#if failed}
    <p role="alert">The plays didn't load. <button type="button" class="button quiet" onclick={load}>Try again</button></p>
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
  .alone { background: color-mix(in srgb, var(--ink-sun) 40%, transparent); }
  .under { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.25rem 1.5rem; }
  .under p { flex: 1 1 18rem; }

  /* Eleven bars, and a slider that stops under the middle of each. */
  .caption { margin-bottom: -0.6rem; font-size: 0.875rem; color: var(--site-fg-muted); }
  .losses { container-type: inline-size; display: flex; box-sizing: border-box; height: 9rem; padding-top: 1.3rem; }
  .losses span { display: grid; grid-template-rows: minmax(0, 1fr) 1.5rem; flex: 1; align-items: end; justify-items: center; }
  .losses i { position: relative; width: 70%; border-radius: 3px 3px 0 0; background: var(--ink-sea); }
  .losses .on i { background: var(--ink-orange); }
  .losses small { position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); font-style: normal; font-size: 0.75rem; line-height: 1.5; font-variant-numeric: tabular-nums; }
  .losses b { font-weight: 400; font-variant-numeric: tabular-nums; }
  .losses .on :is(b, small) { font-weight: 700; }
  @container (max-width: 26rem) {
    .losses span:not(.on) small { display: none; }
  }
  input[type='range'] { width: calc(100% * 10 / 11 + 24px); margin: -0.6rem auto 0; }

  .type { display: grid; gap: 0.3rem; font-weight: 600; }
  .ideas { display: flex; flex-wrap: wrap; align-items: center; gap: 0 1.1rem; margin-top: 0.4rem; }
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
  .seen { display: inline-block; min-width: 1.5em; margin-right: 0.15em; border: 1.5px solid var(--ink-red); border-radius: var(--radius-sm); font-family: var(--font-mono); text-align: center; }
  .says { min-height: 4.8em; }
</style>
