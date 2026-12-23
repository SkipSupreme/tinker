<script lang="ts">
  import { onMount } from 'svelte';
  import { seededRng } from '../../lib/m18/engine';
  import { rank, write, type Knobs, type Letter } from '../../lib/m18/sampler';
  import { decode, encode, nameOf, spoken, VOCAB } from '../../lib/m18/text';
  import { voice } from '../../lib/m18/voice.svelte';

  /** The model writing, and what you can change about it. Every step of the lesson has only the part it talks about. */
  interface Props {
    /**
     * letters      what else could have gone in each place
     * temperature  the first knob
     * cut          top-k and top-p, and the bars they cut
     * start        what it goes on from
     * all          everything, to play with
     */
    show?: 'letters' | 'temperature' | 'cut' | 'start' | 'all';
  }
  let { show = 'all' }: Props = $props();
  const has = $derived({
    start: show === 'start' || show === 'all',
    choice: show === 'letters' || show === 'all',
    bars: show === 'letters' || show === 'cut' || show === 'all',
    temperature: show === 'temperature' || show === 'all',
    cut: show === 'cut' || show === 'all',
    dice: show === 'cut' || show === 'all',
  });

  const LENGTH = 180;
  /** The slider keeps up to 20 characters. One further and it keeps them all. */
  const K_OFF = 21;
  const OURS: Knobs = { temperature: 0.8, topK: K_OFF, topP: 1 };
  const id = $props.id();

  let prompt = $state('ROMEO:');
  let temperature = $state(OURS.temperature);
  let topK = $state(OURS.topK);
  let topP = $state(OURS.topP);
  let dice = $state(1);
  let letters = $state.raw<Letter[]>([]);
  let hasStopped = $state(false);
  /** Which letter's choices are on show. */
  let at = $state(0);
  let width = $state(640);
  let rem = $state(16);

  // The prompt box can't hold a line break, and every speech starts with one.
  const start = $derived(encode(prompt.endsWith(':') ? `${prompt}\n` : prompt));
  const strange = $derived([...new Set([...new Intl.Segmenter().segment(prompt)].map((s) => s.segment).filter((c) => !VOCAB.includes(c)))]);
  const knobs = $derived<Knobs>({ temperature, topK: topK === K_OFF ? VOCAB.length : topK, topP });
  const spot = $derived(letters[Math.min(at, letters.length - 1)]);
  const ranked = $derived(spot && rank(spot.scores, knobs));
  const changed = $derived(temperature !== OURS.temperature || topK !== OURS.topK || topP !== OURS.topP);

  onMount(() => {
    rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    return voice.join();
  });

  // Whatever changes, it starts over, and what it was writing before that stops.
  $effect(() => {
    const { model } = voice;
    if (!model) return;
    hasStopped = false;
    const page = write(model.next, start, LENGTH, knobs, seededRng(`dice ${dice}`));
    let isOver = false;
    void (async () => {
      const next: Letter[] = [];
      for await (const letter of page) {
        if (isOver) return;
        next.push(letter);
        letters = [...next];
      }
    })().catch((e) => {
      if (isOver) return;
      console.error(e);
      hasStopped = true;
    });
    return () => (isOver = true);
  });

  const fits = $derived(Math.max(5, Math.min(30, Math.floor(width / (2 * rem)))));
  const bars = $derived.by(() => {
    if (!ranked || !spot) return [];
    const { ids, p, kept, mass } = ranked;
    const places = Array.from({ length: fits }, (_, i) => i);
    // The one that got picked is always there, if need be in the last place.
    const picked = ids.indexOf(spot.id);
    if (picked >= fits) places[fits - 1] = picked;
    return places.map((i) => ({ id: ids[i], isKept: i < kept, share: i < kept ? p[i] / mass : p[i], isPicked: i === picked, isApart: i >= fits }));
  });
  const tallest = $derived(Math.max(0.001, ...bars.map((b) => b.share)));

  function look(event: MouseEvent): void {
    const letter = (event.target as HTMLElement).closest<HTMLElement>('[data-at]');
    if (letter) at = Number(letter.dataset.at);
  }
  function percent(p: number): string {
    if (p < 0.001) return 'under 0.1%';
    if (p >= 0.995) return p < 1 ? 'over 99%' : '100%';
    return `${(p * 100).toFixed(p < 0.0995 ? 1 : 0)}%`;
  }
  const says = $derived.by(() => {
    if (!ranked || !spot) return '';
    if (ranked.kept === 1) return `It had no choice, and it wrote ${spoken(spot.id)}.`;
    const chance = percent(ranked.p[ranked.ids.indexOf(spot.id)] / ranked.mass);
    return `It could pick ${ranked.kept === VOCAB.length ? 'any of the 65' : `from ${ranked.kept}`}, and it wrote ${spoken(spot.id)}, which had a chance of ${chance}.`;
  });
</script>

<div class={['widget', { tall: has.bars }]}>
  {#if has.start || (has.choice && voice.mine)}
    <div class="top">
      {#if has.start}
        <label class="prompt">
          Start it off with
          <input type="text" bind:value={prompt} maxlength="60" autocomplete="off" spellcheck="false" />
        </label>
      {/if}
      {#if has.choice && voice.mine}
        <fieldset>
          <legend>Written by</legend>
          {#each [['mine', 'your model'], ['ours', 'ours']] as const as [which, name] (which)}
            <label><input type="radio" name="{id}-model" checked={voice.which === which} onchange={() => voice.use(which)} />{name}</label>
          {/each}
        </fieldset>
      {/if}
    </div>
    {#if strange.length}<p class="note">It has never seen {strange.map((c) => `"${c}"`).join(', ')}, so {strange.length === 1 ? 'that is' : 'those are'} left out.</p>{/if}
  {/if}

  <!-- The slider under the bars does the same for a keyboard. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class={['page', { picks: has.bars }]} onclick={has.bars ? look : undefined}>
    <b>{decode(start)}</b>{#each letters as { id }, i (i)}<span data-at={i} class={{ here: has.bars && i === at, break: VOCAB[id] === '\n' }}>{VOCAB[id] === '\n' ? '↵\n' : VOCAB[id]}</span>{/each}
    {#if hasStopped || voice.hasFailed}<i>The model stopped. Reload the page to start it again.</i>{:else if !voice.model}<i>Opening the model.</i>{/if}
  </div>

  {#if has.bars}
    <div class="choice">
      <div class="bars" bind:clientWidth={width} style:--count={fits} role="img" aria-label={`The likeliest characters at this spot: ${bars.slice(0, 5).map((b) => `${spoken(b.id)} ${percent(b.share)}`).join(', ')}`}>
        {#each bars as { id, isKept, share, isPicked, isApart }, i (i)}
          <div class={['bar', { cut: !isKept, picked: isPicked, apart: isApart }]}>
            <small>{isKept && (share >= 0.015 || isPicked) ? (share < 0.01 ? '<1%' : `${Math.round(share * 100)}%`) : ''}</small>
            <i style:height="{(share / tallest) * 100}%"></i>
            <span>{nameOf(id)}</span>
          </div>
        {/each}
      </div>
      <label class="along">
        <span>Letter <span class="num">{Math.min(at, Math.max(0, letters.length - 1)) + 1}</span></span>
        <input type="range" min="0" max={LENGTH - 1} bind:value={at} aria-valuetext={spot ? `letter ${at + 1}, ${spoken(spot.id)}` : `letter ${at + 1}`} />
      </label>
      <p class="says" aria-live="polite">{says}</p>
    </div>
  {/if}

  {#if has.temperature || has.cut}
    <div class="knobs">
      {#if has.temperature}
        <label>
          <span>Temperature <span class="now">{temperature.toFixed(2)}</span></span>
          <input type="range" min="0.1" max="2" step="0.05" bind:value={temperature} />
        </label>
      {/if}
      {#if has.cut}
        <label>
          <span>Top-k <span class="now">{topK === K_OFF ? 'off' : topK}</span></span>
          <input type="range" min="1" max={K_OFF} step="1" bind:value={topK} aria-valuetext={topK === K_OFF ? 'off' : `${topK} characters`} />
        </label>
        <label>
          <span>Top-p <span class="now">{topP === 1 ? 'off' : topP.toFixed(2)}</span></span>
          <input type="range" min="0.05" max="1" step="0.05" bind:value={topP} aria-valuetext={topP === 1 ? 'off' : topP.toFixed(2)} />
        </label>
      {/if}
    </div>
  {/if}

  {#if has.dice || has.temperature}
    <div class="row">
      {#if has.dice}
        <button type="button" class="button plain" disabled={!voice.model} onclick={() => (dice += 1)}>Roll new dice</button>
        <button type="button" class="button quiet" disabled={dice === 1 || !voice.model} onclick={() => (dice = 1)}>First dice again</button>
      {/if}
      <button type="button" class="button quiet" disabled={!changed} onclick={() => ({ temperature, topK, topP } = OURS)}>{has.cut ? 'Reset the knobs' : 'Back to 0.80'}</button>
    </div>
  {/if}
</div>

<style>
  .widget {
    display: grid;
    gap: 1rem;
    padding: clamp(1rem, 3vw, 1.5rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--demo-card);
    box-shadow: var(--shadow-card);
  }
  .widget > * { min-width: 0; }
  .widget p { margin: 0; }
  .top { display: flex; flex-wrap: wrap; align-items: end; gap: 0.75rem 2rem; }
  .prompt { display: grid; flex: 1 1 14rem; gap: 0.3rem; font-weight: 600; font-size: 0.9375rem; }
  .prompt input {
    width: 100%;
    min-height: 48px;
    padding: 0.5rem 0.75rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--input-bg);
    color: var(--site-fg);
    font-weight: 400;
    font-size: 1rem;
  }
  fieldset { display: flex; flex-wrap: wrap; gap: 0 1.25rem; margin: 0; padding: 0; border: 0; }
  legend { padding: 0; font-weight: 600; font-size: 0.9375rem; }
  fieldset label { display: flex; align-items: center; gap: 0.5rem; min-height: 44px; }
  fieldset input { accent-color: var(--ink-orange); width: 18px; height: 18px; }
  .note { color: var(--site-fg-muted); }
  .page {
    height: 16rem;
    padding: 1rem 1.25rem;
    overflow-y: auto;
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
    font-family: var(--font-display);
    font-size: 1.125rem;
    line-height: 1.6;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .picks { cursor: pointer; }
  .page b { font-weight: 700; }
  .page i { font-family: var(--font-body); font-style: normal; font-size: 1rem; color: var(--site-fg-muted); }
  .break { color: var(--site-fg-muted); }
  .here { border-radius: 3px; background: var(--ink-orange-text); color: var(--on-ink); box-shadow: 0 0 0 1px var(--ink-orange-text); }
  .choice { display: grid; gap: 0.25rem; container-type: inline-size; }
  .bars { display: grid; grid-template-columns: repeat(var(--count), minmax(0, 1fr)); height: 11rem; }
  .bar { position: relative; display: grid; grid-template-rows: 1.2rem minmax(0, 1fr) 1.5rem; align-items: end; justify-items: center; }
  .bar small { font-size: 0.75rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .bar i { width: 72%; min-height: 2px; border-radius: 4px 4px 0 0; background: var(--ink-sea); }
  .bar span { font-family: var(--font-mono); font-size: 0.875rem; }
  .cut i { background: color-mix(in srgb, var(--site-fg-muted) 40%, transparent); }
  .cut span { color: var(--site-fg-muted); }
  .picked i { background: var(--ink-orange); }
  .picked span { padding: 0 0.3em; border-radius: 3px; background: var(--ink-orange-text); color: var(--on-ink); }
  /* It ranks further down than there is room for. */
  .apart { border-left: 1.5px dashed var(--site-fg-muted); }
  .along { display: grid; grid-template-columns: 6rem minmax(0, 1fr); align-items: center; gap: 1rem; font-weight: 600; }
  .says { min-height: 1.6em; }
  .knobs { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(11rem, 100%), 1fr)); gap: 0.5rem 1.75rem; }
  .tall .knobs { padding-top: 1rem; border-top: 1px solid var(--demo-card-border); }
  .knobs label { display: grid; font-weight: 600; }
  .knobs label > span { display: flex; justify-content: space-between; }
  .now { font-weight: 400; }
  .now, .num { font-variant-numeric: tabular-nums; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem; }
  @media (max-width: 560px) {
    .page { height: 13rem; }
    .says { min-height: 3.2em; }
  }
  /* Letters twice as big leave no room for a name beside the slider. */
  @container (max-width: 18rem) {
    .along { grid-template-columns: minmax(0, 1fr); gap: 0; }
  }
</style>
