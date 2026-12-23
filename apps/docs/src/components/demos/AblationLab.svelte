<script lang="ts">
  /**
   * The trained model with pieces switched off. What it loses was measured beforehand,
   * on held-out text. What it writes is made here, with the same pieces missing.
   */
  import { onMount, tick } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { M18_CONFIG } from '../../lib/m18/engine/config';
  import type { ModelParamData } from '../../lib/m18/engine/core';
  import { seededRng } from '../../lib/m18/engine/rng';
  import { write } from '../../lib/m18/sampler';
  import { COUNTING, decode, encode } from '../../lib/m18/text';
  import { LAST_NORM, LOSS } from './ablation';
  import { trainedModel } from './attention';
  import { ADDED, pieces, running, scores } from './stream';

  const { contextLen, vocabSize } = M18_CONFIG;
  const PIECES = [...ADDED, 'last LayerNorm'];
  const PROMPT = 'ROMEO:\n';
  const LETTERS = 90;
  const BLIND = Math.log(vocabSize);

  const loss = (off: Iterable<number>): number => LOSS[[...off].reduce((bits, i) => bits + (1 << i), 0)] / 1000;
  /** What the loss goes up by when one piece alone is off. */
  const COSTS = PIECES.map((_, i) => loss([i]) - loss([]));
  const worst = Math.max(...COSTS);

  const off = new SvelteSet<number>();
  /** The pieces that have been switched off on their own. Their bars stay. */
  const tried = new SvelteSet<number>();
  function flip(i: number) {
    if (!off.delete(i)) off.add(i);
    if (off.size === 1) for (const only of off) tried.add(only);
  }

  const now = $derived(loss(off));
  const verdict = $derived(
    off.size === 0
      ? 'That is the whole model.'
      : now > BLIND
        ? `A blind guess among ${vocabSize} characters costs ${BLIND.toFixed(2)}, so this is worse than knowing nothing.`
        : now > COUNTING[0]
          ? `Going only by how common each letter is costs ${COUNTING[0].toFixed(2)}, and that is better than this.`
          : now > COUNTING[1]
            ? `A table of letter pairs costs ${COUNTING[1].toFixed(2)}, and that is better than this.`
            : `Still better than a table of letter pairs, which costs ${COUNTING[1].toFixed(2)}.`,
  );

  let weights = $state.raw<ModelParamData | null>(null);
  let failed = $state(false);
  let written = $state('');
  /** An empty line is a character it chose too, and without a sign for it the page can look blank. */
  const page = $derived(written.replace(/(?<=^|\n)\n/g, '↵\n'));
  let sheet = $state<HTMLElement>();

  onMount(async () => {
    try {
      weights = await trainedModel();
    } catch (e) {
      console.warn(e);
      failed = true;
    }
  });

  $effect(() => {
    if (!weights) return;
    const model = weights;
    const missing = new Set(off);
    let stopped = false;
    written = '';
    void (async () => {
      const next = async (ids: number[]) => {
        await new Promise((resolve) => setTimeout(resolve));
        const stream = running(pieces(model, ids.slice(-contextLen), missing))[ADDED.length];
        return scores(model, stream, !missing.has(LAST_NORM)).slice(-vocabSize);
      };
      const dice = seededRng('hamlet:text');
      for await (const { id } of write(next, encode(PROMPT), LETTERS, { temperature: 0.8, topK: vocabSize, topP: 1 }, dice)) {
        if (stopped) return;
        written += decode([id]);
        await tick();
        if (stopped || !sheet) return;
        if (sheet.scrollHeight > sheet.clientHeight) {
          // The page is full, so the letter that didn't fit comes off again.
          written = written.slice(0, -1);
          return;
        }
      }
    })();
    return () => (stopped = true);
  });
</script>

<div class="widget">
  <p class="try">Switch one piece off, then switch it back on and try another. Which one can't it do without?</p>

  <div class="sides">
    <!-- Written from the bottom up, and drawn that way too. -->
    <ol class="stack">
      <li class="end"><span class="line first"><i></i></span><span>the start</span></li>
      {#each PIECES as piece, i (piece)}
        <li>
          <span class={['line', { off: off.has(i) }]}><i>{i === LAST_NORM ? '' : '+'}</i></span>
          <button type="button" aria-pressed={!off.has(i)} onclick={() => flip(i)}>{piece}</button>
          <span class="cost">
            {#if tried.has(i)}<i style:width="calc((100% - 3.2rem) * {COSTS[i] / worst})"></i><span>+{COSTS[i].toFixed(2)}</span>{/if}
          </span>
        </li>
      {/each}
      <li class="end"><span class="line last"><i></i></span><span>the token table, and a guess</span></li>
    </ol>

    <div class="result">
      <div class="loss" role="status">
        <p class="big">Loss <b>{now.toFixed(2)}</b></p>
        <p>{verdict}</p>
      </div>
      <div class="page" role="group" aria-label="What it writes now" bind:this={sheet}><b>{PROMPT}</b>{page}</div>
      {#if failed}<p>The model didn't load, so it can't write. Check your connection and reload the page.</p>{/if}
      <button type="button" class="button quiet" disabled={off.size === 0} onclick={() => off.clear()}>Switch everything back on</button>
    </div>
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

  .sides { display: grid; gap: 1.25rem 1.75rem; }
  .sides > * { min-width: 0; }
  @media (min-width: 680px) {
    .sides { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); }
  }

  .stack { display: flex; flex-direction: column-reverse; margin: 0; padding: 0; list-style: none; }
  .stack li { display: grid; grid-template-columns: 1.75rem 8.6rem minmax(0, 1fr); align-items: center; gap: 0 0.6rem; min-height: 3.1rem; margin: 0; }
  .stack .end { grid-template-columns: 1.75rem 1fr; min-height: 2rem; color: var(--site-fg-muted); }
  .stack button {
    min-height: 44px;
    padding: 0.2rem 0.75rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: none;
    color: var(--site-fg-muted);
    font-size: 0.9375rem;
    cursor: pointer;
  }
  .stack button:hover { border-color: var(--river); }
  .stack button[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  /* The stream, with a plus wherever a piece adds something to it. */
  .line { position: relative; align-self: stretch; display: grid; place-items: center; }
  .line::before { content: ''; position: absolute; inset: 0 auto 0 50%; width: 3px; transform: translateX(-50%); background: var(--ink-sea); }
  .line.first::before { bottom: 50%; }
  .line.last::before { top: 50%; }
  .line i { position: relative; display: grid; place-items: center; width: 1.25rem; height: 1.25rem; border-radius: 50%; background: var(--ink-sea-text); color: var(--on-ink); font-style: normal; font-weight: 700; line-height: 1; }
  .line:is(.first, .last) i { width: 0.7rem; height: 0.7rem; }
  .line i:empty:not(.first i, .last i) { height: 0.5rem; border-radius: 2px; }
  .line.off i { visibility: hidden; }

  .cost { display: flex; align-items: center; gap: 0.4rem; }
  .cost i { flex: none; height: 0.9rem; border-radius: 0 var(--radius-sm) var(--radius-sm) 0; background: var(--ink-red); }

  .result { display: grid; align-content: start; justify-items: start; gap: 0.75rem; }
  .big { font-size: 1.6rem; line-height: 1.3; }
  .loss { min-height: 7rem; }
  .page {
    box-sizing: content-box;
    justify-self: stretch;
    height: 7lh;
    padding: 0.9rem 1.1rem;
    overflow: hidden;
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
    font-family: var(--font-display);
    font-size: 1.0625rem;
    line-height: 1.6;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
