<script lang="ts">
  /**
   * The same 64 characters four times, once for each head of a block in the
   * trained model. Pick a character and every head shades what it looks at.
   */
  import { onMount } from 'svelte';
  import type { ModelParamData } from '../../lib/m18/engine/core';
  import { encode, nameOf } from '../../lib/m18/text';
  import { ownModel, run, scoresOf, sharesOf, trainedModel } from './attention';

  const TEXT = 'ROMEO:\nBut, soft! what light through yonder window breaks?\nIt is';
  const IDS = encode(TEXT);
  const LETTERS = IDS.map(nameOf);
  /** Four blocks, with four heads in each. */
  const FOUR = [0, 1, 2, 3];

  let phase = $state<'opening' | 'ready' | 'failed'>('opening');
  let models = $state.raw<{ ours?: ModelParamData; own?: ModelParamData | null }>({});
  let isOwn = $state(false);
  let block = $state(0);
  let at = $state(63);

  /** What every block makes of every character. */
  const made = $derived.by(() => {
    const model = isOwn ? models.own : models.ours;
    return model && run(model, IDS).made;
  });
  const heads = $derived(FOUR.map((head) => made && sharesOf(scoresOf(made[block], head, at), at)));

  async function open(): Promise<void> {
    phase = 'opening';
    try {
      models = { ours: await trainedModel() };
      phase = 'ready';
    } catch (e) {
      console.warn(e);
      phase = 'failed';
      return;
    }
    models = { ...models, own: await ownModel() };
  }
  onMount(() => void open());

  function pick(event: MouseEvent): void {
    const letter = (event.target as HTMLElement).closest<HTMLElement>('[data-at]');
    if (letter) at = Number(letter.dataset.at);
  }

  const favorite = (shares: readonly number[]): number => shares.indexOf(Math.max(...shares));
  const percent = (p: number): string => `${Math.round(100 * p)}%`;
  const spoken = (j: number): string => ({ '↵': 'a line break', '␣': 'a space' })[LETTERS[j]] ?? LETTERS[j];
</script>

<div class="widget">
  <p class="try">Tap a character and see where each head looks. Which head keeps finding the last line break?</p>

  <div class="row" role="group" aria-label="Block">
    {#each FOUR as b (b)}
      <button type="button" class="pill" aria-pressed={block === b} onclick={() => (block = b)}>Block {b + 1}</button>
    {/each}
  </div>

  <!-- The slider under the text does the same for a keyboard. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="heads" onclick={pick}>
    {#each heads as shares, h (h)}
      <div class="head">
        <p>
          <b>Head {h + 1}</b>
          {#if shares}
            {@const j = favorite(shares)}
            <span aria-hidden="true">mostly {#if j === at}itself{:else}<span class="letter">{LETTERS[j]}</span>{/if} {percent(shares[j])}</span>
            <span class="sr-only">looks mostly at {j === at ? 'itself' : `${spoken(j)} at position ${j}`}, {percent(shares[j])}</span>
          {:else if phase === 'opening'}
            <span>opening the model</span>
          {/if}
        </p>
        <div class="text" aria-hidden="true">
          {#each LETTERS as letter, j (j)}
            <span data-at={j} class={{ asks: j === at, later: j > at }} style:--share={shares && j <= at ? Math.sqrt(shares[j]) : 0}>{letter}</span>
          {/each}
        </div>
      </div>
    {/each}
  </div>

  <label class="slider">
    <span><span class="letter asks">{LETTERS[at]}</span> at position <b>{at}</b> is asking</span>
    <input type="range" min="0" max="63" bind:value={at} aria-valuetext="{spoken(at)}, position {at}" />
  </label>

  {#if models.own}
    <fieldset>
      <legend>Whose heads?</legend>
      <label><input type="radio" name="whose" checked={!isOwn} onchange={() => (isOwn = false)} />our model's</label>
      <label><input type="radio" name="whose" checked={isOwn} onchange={() => (isOwn = true)} />your model's</label>
    </fieldset>
  {/if}

  {#if phase === 'failed'}
    <p class="failed" role="alert">The model didn't load. <button type="button" class="button quiet" onclick={() => void open()}>Try again</button></p>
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
  b { font-variant-numeric: tabular-nums; }
  .try { font-weight: 600; line-height: 1.5; }
  .row { display: grid; grid-template-columns: repeat(4, minmax(0, 6rem)); gap: clamp(0.25rem, 1.5vw, 0.5rem); }
  .pill {
    padding: 0.4rem 0;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    /* Four of them side by side, down to a 320 px screen. */
    font-size: clamp(0.8rem, 4.3vw, 1em);
    white-space: nowrap;
    cursor: pointer;
  }
  .pill:hover { border-color: var(--river); }
  .pill[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  .heads { display: grid; gap: 0.9rem 1.25rem; }
  .head p { display: flex; justify-content: space-between; margin-bottom: 0.25rem; }
  .letter { font-family: var(--font-mono); font-weight: 700; }
  .text { display: grid; grid-template-columns: repeat(16, minmax(0, 1fr)); overflow: hidden; border-radius: var(--radius-md); background: var(--demo-stage); font-family: var(--font-mono); }
  .text span {
    display: grid;
    place-items: center;
    height: 1.75rem;
    /* Never dark enough to swallow the letter on it. */
    background: color-mix(in srgb, var(--ink-sea) calc(60% * var(--share)), transparent);
    cursor: pointer;
  }
  .text .later { color: var(--site-fg-muted); }
  .text .asks, .letter.asks { background: var(--ink-orange-text); color: var(--on-ink); }
  .text .asks { border-radius: 3px; }
  .letter.asks { padding: 0.05em 0.4em; border-radius: 3px; }

  .slider { display: grid; gap: 0.25rem; }
  .slider input { width: 100%; }
  fieldset { display: flex; flex-wrap: wrap; gap: 0 1.25rem; margin: 0; padding: 0; border: 0; }
  legend { padding: 0; font-weight: 600; }
  fieldset label { display: flex; align-items: center; gap: 0.5rem; min-height: 44px; }
  fieldset input { width: 18px; height: 18px; accent-color: var(--ink-orange); }
  .failed { display: flex; flex-wrap: wrap; align-items: center; gap: 0 0.75rem; }

  @media (min-width: 640px) {
    .heads { grid-template-columns: 1fr 1fr; }
  }
</style>
