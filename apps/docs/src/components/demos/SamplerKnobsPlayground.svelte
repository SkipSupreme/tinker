<script lang="ts">
  import { onMount } from 'svelte';
  import { seededRng } from '../../lib/m18/engine';
  import { openFile, openModel, referenceModel, type ModelFile, type OpenModel } from '../../lib/m18/model';
  import { savedModel } from '../../lib/m18/saved';
  import { rank, write, type Knobs, type Letter } from '../../lib/m18/sampler';
  import { encode, nameOf, VOCAB } from '../../lib/m18/text';

  const OURS: Knobs = { temperature: 0.8, topK: 65, topP: 1 };
  const LENGTH = 180;

  let files = $state.raw<{ mine: ModelFile | null; ours: ModelFile | null }>({ mine: null, ours: null });
  let which = $state<'mine' | 'ours'>('ours');
  let phase = $state<'opening' | 'ready' | 'failed'>('opening');
  let model: OpenModel | null = null;

  let prompt = $state('ROMEO:');
  let knobs = $state<Knobs>({ ...OURS });
  let dice = $state(1);
  let letters = $state.raw<Letter[]>([]);
  let isWriting = $state(false);
  /** Which letter's choices are on show. */
  let at = $state(0);
  let width = $state(640);
  let turn = 0;

  // The prompt box can't hold a line break, and every speech starts with one.
  const start = $derived(encode(prompt.endsWith(':') ? `${prompt}\n` : prompt));
  const strange = $derived([...new Set([...prompt].filter((c) => !VOCAB.includes(c)))]);
  const spot = $derived(letters[Math.min(at, letters.length - 1)]);
  const ranked = $derived(spot && rank(spot.scores, knobs));
  const changed = $derived(knobs.temperature !== OURS.temperature || knobs.topK !== OURS.topK || knobs.topP !== OURS.topP);

  const BAR = 31;
  const shownBars = $derived(Math.min(30, Math.floor(width / BAR)));
  const bars = $derived.by(() => {
    if (!ranked) return [];
    const { ids, p, kept, mass } = ranked;
    return ids.slice(0, shownBars).map((id, i) => ({ id, isKept: i < kept, share: i < kept ? p[i] / mass : p[i] }));
  });
  const tallest = $derived(Math.max(0.001, ...bars.map((b) => b.share)));

  async function rewrite(): Promise<void> {
    if (!model) return;
    const mine = ++turn;
    isWriting = true;
    const next: Letter[] = [];
    try {
      for await (const letter of write(model.next, start, LENGTH, { ...knobs }, seededRng(`dice ${dice}`))) {
        if (mine !== turn) return;
        next.push(letter);
        letters = [...next];
      }
    } catch (e) {
      console.error(e);
      if (mine === turn) phase = 'failed';
    }
    if (mine === turn) isWriting = false;
  }

  async function use(choice: 'mine' | 'ours'): Promise<void> {
    const mine = ++turn;
    model?.close();
    model = null;
    which = choice;
    phase = 'opening';
    try {
      if (choice === 'ours' && !files.ours) files = { ...files, ours: await referenceModel() };
      if (mine !== turn) return;
      const file = files[choice];
      if (!file) throw new Error('There is no model of their own to open.');
      const opened = await openModel(file.weights);
      // They picked the other one meanwhile, or left.
      if (mine !== turn) return opened.close();
      model = opened;
      phase = 'ready';
      void rewrite();
    } catch (e) {
      console.error(e);
      if (mine === turn) phase = 'failed';
    }
  }

  onMount(() => {
    void savedModel().then(async (saved) => {
      try {
        if (saved) files = { ...files, mine: await openFile(saved.file) };
      } catch {
        /* An older file. Ours will do. */
      }
      return use(files.mine ? 'mine' : 'ours');
    });
    return () => {
      turn++;
      model?.close();
    };
  });

  function look(event: MouseEvent): void {
    const letter = (event.target as HTMLElement).closest<HTMLElement>('[data-at]');
    if (letter) at = Number(letter.dataset.at);
  }

  const percent = (p: number) => (p >= 0.995 ? '100%' : p >= 0.0995 ? `${Math.round(p * 100)}%` : p >= 0.001 ? `${(p * 100).toFixed(1)}%` : '0%');
  const spoken = (id: number) => ({ '↵': 'a line break', '␣': 'a space' })[nameOf(id)] ?? `"${nameOf(id)}"`;
  const says = $derived.by(() => {
    if (!ranked || !spot) return '';
    const place = ranked.ids.indexOf(spot.id);
    const share = place < ranked.kept ? ranked.p[place] / ranked.mass : 0;
    const choices = ranked.kept === 1 ? 'It had no choice' : ranked.kept === 65 ? 'It could pick any of the 65' : `It could pick from ${ranked.kept}`;
    return `${choices}, and it wrote ${spoken(spot.id)}${ranked.kept > 1 ? `, which had a chance of ${percent(share)}` : ''}.`;
  });
</script>

<div class="widget">
  <div class="top">
    <label class="prompt">
      Start it off with
      <input type="text" bind:value={prompt} maxlength="60" autocomplete="off" spellcheck="false" oninput={() => void rewrite()} />
    </label>
    {#if files.mine}
      <fieldset>
        <legend>Written by</legend>
        <label><input type="radio" name="model" checked={which === 'mine'} onchange={() => use('mine')} />your model</label>
        <label><input type="radio" name="model" checked={which === 'ours'} onchange={() => use('ours')} />ours</label>
      </fieldset>
    {/if}
  </div>
  {#if strange.length}<p class="note">It has never seen {strange.map((c) => `"${c}"`).join(', ')}, so {strange.length === 1 ? 'that is' : 'those are'} left out.</p>{/if}

  <!-- The slider under the bars does the same for a keyboard. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="page" onclick={look}>
    <b>{prompt.endsWith(':') ? `${prompt}\n` : prompt}</b>{#each letters as { id }, i (i)}<span data-at={i} class:here={i === at} class:break={VOCAB[id] === '\n'}>{VOCAB[id] === '\n' ? '↵\n' : VOCAB[id]}</span>{/each}
    {#if phase === 'opening'}<i>Opening the model.</i>{:else if phase === 'failed'}<i>The model stopped. Reload the page to start it again.</i>{/if}
  </div>

  <div class="choice">
    <div class="bars" bind:clientWidth={width} style:--count={shownBars} role="img" aria-label={`The likeliest characters at this spot: ${bars.slice(0, 5).map((b) => `${spoken(b.id)} ${percent(b.share)}`).join(', ')}`}>
      {#each bars as { id, isKept, share }, i (i)}
        <div class="bar" class:cut={!isKept} class:picked={id === spot?.id}>
          <small>{share >= 0.015 ? `${Math.round(share * 100)}%` : ''}</small>
          <i style:height="{(share / tallest) * 100}%"></i>
          <span>{nameOf(id)}</span>
        </div>
      {/each}
    </div>
    <label class="along">
      Letter {Math.min(at, Math.max(0, letters.length - 1)) + 1}
      <input type="range" min="0" max={LENGTH - 1} bind:value={at} />
    </label>
    <p class="says">{says}</p>
  </div>

  <div class="knobs">
    <label>
      <span>Temperature <span class="now">{knobs.temperature.toFixed(2)}</span></span>
      <input type="range" min="0.1" max="2" step="0.05" bind:value={knobs.temperature} oninput={() => void rewrite()} />
    </label>
    <label>
      <span>Top-k <span class="now">{knobs.topK === 65 ? 'off' : knobs.topK}</span></span>
      <input type="range" min="1" max="65" step="1" bind:value={knobs.topK} oninput={() => void rewrite()} aria-valuetext={knobs.topK === 65 ? 'off' : `${knobs.topK} characters`} />
    </label>
    <label>
      <span>Top-p <span class="now">{knobs.topP === 1 ? 'off' : knobs.topP.toFixed(2)}</span></span>
      <input type="range" min="0.05" max="1" step="0.05" bind:value={knobs.topP} oninput={() => void rewrite()} aria-valuetext={knobs.topP === 1 ? 'off' : knobs.topP.toFixed(2)} />
    </label>
  </div>

  <div class="row">
    <button type="button" class="button plain" disabled={phase !== 'ready'} onclick={() => { dice += 1; void rewrite(); }}>Roll new dice</button>
    <button type="button" class="button quiet" disabled={dice === 1 || phase !== 'ready'} onclick={() => { dice = 1; void rewrite(); }}>First dice again</button>
    <button type="button" class="button quiet" disabled={!changed} onclick={() => { knobs = { ...OURS }; void rewrite(); }}>Reset the knobs</button>
  </div>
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
    height: 18rem;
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
    cursor: pointer;
  }
  .page b { font-weight: 700; }
  .page i { font-family: var(--font-body); font-style: normal; font-size: 1rem; color: var(--site-fg-muted); }
  .break { color: var(--site-fg-muted); }
  .here { border-radius: 3px; background: var(--ink-orange-text); color: var(--on-ink); box-shadow: 0 0 0 1px var(--ink-orange-text); }
  .choice { display: grid; gap: 0.25rem; }
  .bars { display: grid; grid-template-columns: repeat(var(--count), minmax(0, 1fr)); height: 11rem; }
  .bar { display: grid; grid-template-rows: 1.2rem minmax(0, 1fr) 1.5rem; align-items: end; justify-items: center; }
  .bar small { font-size: 0.75rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .bar i { width: 72%; min-height: 2px; border-radius: 4px 4px 0 0; background: var(--ink-sea); }
  .bar span { font-family: var(--font-mono); font-size: 0.875rem; }
  .cut i { background: color-mix(in srgb, var(--site-fg-muted) 40%, transparent); }
  .cut span, .cut small { color: var(--site-fg-muted); }
  .picked i { background: var(--ink-orange); }
  .picked span { padding: 0 0.3em; border-radius: 3px; background: var(--ink-orange-text); color: var(--on-ink); }
  .along { display: grid; grid-template-columns: 6rem minmax(0, 1fr); align-items: center; gap: 1rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  .says { min-height: 1.6em; font-variant-numeric: tabular-nums; }
  .knobs { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.5rem 1.75rem; padding-top: 1rem; border-top: 1px solid var(--demo-card-border); }
  .knobs label { display: grid; font-weight: 600; }
  .knobs label > span { display: flex; justify-content: space-between; }
  .now { font-weight: 400; font-variant-numeric: tabular-nums; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem; }
  @media (max-width: 560px) {
    .says { min-height: 3.2em; }
  }
</style>
