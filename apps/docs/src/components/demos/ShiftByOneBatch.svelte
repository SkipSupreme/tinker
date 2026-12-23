<script lang="ts">
  /**
   * What a model trains on: pieces of text, and the same pieces again a little further
   * along. The batch is the first one of the recorded run, with the loss on every guess
   * by the weights it started from and by the ones it ended with.
   */
  import { celebrateCorrect } from '../../lib/celebrate';
  import Letter from '../m14/Letter.svelte';
  import { percent } from '../m14/letters';
  import batch from './first-batch.json';
  import { fmt } from './row-vectors';

  interface Props {
    /**
     * piece  eight letters, and the learner lines up the answers
     * batch  32 pieces of 64, and how much each guess cost
     */
    show?: 'piece' | 'batch';
  }
  let { show = 'piece' }: Props = $props();

  const visible = (c: string): string => ({ ' ': '␣', '\n': '↵' })[c] ?? c;
  /** Which of `count` equal parts a tap fell in. The first is 1. */
  const part = (from: number, size: number, count: number): number => Math.min(count, Math.max(1, Math.ceil((count * from) / size)));

  // piece
  const OPENING = 'First Citizen:\nBefore we proceed any further, hear me speak.\n\nAll:\nSpeak, speak.';
  const SIZE = 8;
  const FURTHEST = 3;
  let start = $state(0);
  let shift = $state(0);
  /** How many letters of the piece it has read. */
  let read = $state(5);
  let letters = $state<HTMLElement>();
  let hasSolved = false;
  const reads = $derived(OPENING.slice(start, start + SIZE));
  const answers = $derived(OPENING.slice(start + shift, start + shift + SIZE));
  const isIn = (i: number, from: number): boolean => i >= from && i < from + SIZE;

  function lineUp(): void {
    if (shift !== 1 || hasSolved || !letters) return;
    hasSolved = true;
    celebrateCorrect(letters);
  }
  function chooseColumn(e: MouseEvent & { currentTarget: HTMLElement }): void {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    read = part(e.clientX - left, width, SIZE);
  }

  // batch
  const [PIECES, PLACES] = [batch.pieces.length, batch.pieces[0].length - 1];
  const SHADES = 12;
  /** Losses are in hundredths of a nat. From here on a square is as dark as it gets. */
  const DARKEST = 600;
  let isTrained = $state(false);
  let piece = $state(1);
  let place = $state(8);
  const losses = $derived(isTrained ? batch.after : batch.before);
  const average = $derived(losses.flat().reduce((a, b) => a + b, 0) / (PIECES * PLACES * 100));
  const loss = $derived(losses[piece - 1][place - 1] / 100);
  const text = $derived(batch.pieces[piece - 1]);
  /** One path for each shade, so that 2,048 squares are 13 elements. */
  const paths = $derived.by(() => {
    const drawn = Array.from({ length: SHADES + 1 }, () => '');
    losses.forEach((row, y) => row.forEach((l, x) => (drawn[Math.round(SHADES * Math.min(1, l / DARKEST))] += `M${x} ${y}h1v1h-1z`)));
    return drawn;
  });

  function chooseSquare(e: MouseEvent & { currentTarget: SVGSVGElement }): void {
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    place = part(e.clientX - left, width, PLACES);
    piece = part(e.clientY - top, height, PIECES);
  }
</script>

<div class="widget">
  {#if show === 'piece'}
    <p class="try">The answers are in the wrong place. Slide them until each one is the letter that comes next.</p>

    <p class="source" aria-hidden="true">{#each OPENING as c, i (i)}<span class={{ reads: isIn(i, start), answers: isIn(i, start + shift) }}>{c === '\n' ? '↵' : c}</span>{#if c === '\n'}<wbr />{/if}{/each}</p>

    <div class="rows">
      <span class="name sea">it reads</span>
      <span class="name teal">answer</span>
      <!-- A slider does the same for a keyboard. -->
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <div class="letters" bind:this={letters} role="img" aria-label="The letters it reads, and under each one its answer" onclick={chooseColumn}>
        {#each reads as c, i (i)}
          <span class={['column', { now: i === read - 1 }]}>
            <b class={['sea', { later: i >= read }]}>{visible(c)}</b>
            <b class={['teal', { later: i !== read - 1 }]}>{visible(answers[i])}</b>
          </span>
        {/each}
      </div>
    </div>

    <p class="says" role="status">
      It has read <code>{reads.slice(0, read).replace(/[ \n]/g, visible)}</code> and the answer is <Letter is={answers[read - 1]} />.
      {#if shift === 0}It has already read that, so it can copy.{:else if shift === 1}That's what comes next.{:else}That skips {shift === 2 ? 'one' : 'two'}.{/if}
    </p>

    <div class="sliders">
      <label class="wide">
        <span>Answers moved <strong>{shift}</strong> {shift === 1 ? 'letter' : 'letters'}</span>
        <input type="range" min="0" max={FURTHEST} bind:value={shift} onchange={lineUp} />
      </label>
      <label>
        <span>It has read <strong>{read}</strong> {read === 1 ? 'letter' : 'letters'}</span>
        <input type="range" min="1" max={SIZE} bind:value={read} />
      </label>
      <label>
        <span>Piece starts at letter <strong>{start}</strong></span>
        <input type="range" min="0" max={OPENING.length - SIZE - FURTHEST} bind:value={start} />
      </label>
    </div>
  {:else}
    <p class="try">Every square is one guess. Tap a few, and then look at the same guesses after training.</p>

    <div class="when" role="group" aria-label="Whose guesses">
      <button type="button" class="chip" aria-pressed={!isTrained} onclick={() => (isTrained = false)}>Before training</button>
      <button type="button" class="chip" aria-pressed={isTrained} onclick={() => (isTrained = true)}>After training</button>
    </div>

    <!-- The two sliders do the same for a keyboard. -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <svg viewBox="0 0 {PLACES} {PIECES}" role="img" aria-label="{PIECES} rows of {PLACES} squares. The bluer a square, the bigger the loss." onclick={chooseSquare}>
      {#each paths as d, i (i)}{#if d}<path {d} fill-opacity={i / SHADES} />{/if}{/each}
      <rect x={place - 1} y={piece - 1} width="1" height="1" />
    </svg>
    <p class="scale">loss 0 <i></i> {DARKEST / 100} or more</p>

    <p class="source passage">{#each text as c, i (i)}<span class={{ known: i < place, answers: i === place, later: i > place }}>{c === '\n' ? '↵' : c}</span>{#if c === '\n'}<wbr />{/if}{/each}</p>
    <p class="says" role="status">
      The answer was <Letter is={text[place]} />. The model gave it a chance of <span class="number">{percent(Math.exp(-loss))}</span>, so the loss is <strong>{fmt(loss, 2)}</strong>.
    </p>

    <div class="sliders">
      <label><span>Piece <strong>{piece}</strong> of {PIECES}</span><input type="range" min="1" max={PIECES} bind:value={piece} /></label>
      <label><span>Guess <strong>{place}</strong> of {PLACES}</span><input type="range" min="1" max={PLACES} bind:value={place} /></label>
    </div>

    <p class="average">The average of all {(PIECES * PLACES).toLocaleString('en-US')} squares is <strong>{fmt(average, 2)}</strong></p>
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
  /* Every letter has to stay readable, so what comes later is grayer and lighter, never see-through. */
  .later { color: var(--site-fg-muted); font-weight: 400; }
  .known { font-weight: 700; }

  .source {
    padding: 0.75rem 1rem;
    border-radius: var(--radius-lg);
    background: var(--demo-stage);
    font-family: var(--font-mono);
    font-size: 0.9375rem;
    line-height: 1.9;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }
  /* Two stripes under the text, the answers below what it reads. */
  .reads { box-shadow: 0 3px 0 var(--ink-sea); }
  .answers { box-shadow: 0 3px 0 var(--demo-stage), 0 6px 0 var(--ink-teal); }
  .reads.answers { box-shadow: 0 3px 0 var(--ink-sea), 0 6px 0 var(--ink-teal); }

  .rows { display: grid; grid-template: auto auto / max-content minmax(0, 1fr); gap: 0.35rem 0.5rem; }
  .name { grid-column: 1; align-self: center; font-size: 0.875rem; font-weight: 600; }
  /* The letters have a row of their own, so the grid would place them before a name that has none. */
  .name.sea { grid-row: 1; color: var(--ink-sea-text); }
  .name.teal { grid-row: 2; color: var(--ink-teal-text); }
  .letters { display: grid; grid-row: 1 / span 2; grid-template: subgrid / repeat(8, minmax(0, 1fr)); cursor: pointer; }
  .column { display: grid; grid-row: 1 / span 2; grid-template-rows: subgrid; padding: 0.25rem clamp(0.1rem, 0.6vw, 0.25rem); border: 2px solid transparent; border-radius: var(--radius-md); }
  .column:hover { background: color-mix(in srgb, var(--site-fg) 6%, transparent); }
  .column.now { border-color: var(--ink-orange); }
  .rows b {
    margin: 0 clamp(0px, 0.4vw, 0.2rem);
    padding: 0.35rem 0;
    border-radius: var(--radius-sm);
    font-family: var(--font-mono);
    font-size: 1.125rem;
    line-height: 1.4;
    text-align: center;
  }
  b.sea { background: color-mix(in srgb, var(--ink-sea) 22%, transparent); }
  b.sea.later { background: color-mix(in srgb, var(--ink-sea) 9%, transparent); }
  b.teal { background: color-mix(in srgb, var(--ink-teal) 26%, transparent); }
  b.teal.later { background: color-mix(in srgb, var(--ink-teal) 10%, transparent); }

  .says { min-height: 3em; line-height: 1.5; }
  .sliders { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: 0.5rem 1.75rem; }
  .sliders label { display: grid; }
  .wide { grid-column: 1 / -1; }
  strong, .number { font-variant-numeric: tabular-nums; }

  .when { display: flex; flex-wrap: wrap; gap: 0.6rem; }
  .chip {
    padding: 0.4rem 1rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-pill);
    background: var(--demo-card);
    color: var(--site-fg);
    font-weight: 600;
    cursor: pointer;
  }
  .chip:hover { border-color: var(--river); }
  .chip[aria-pressed='true'] { border-color: var(--river); background: var(--river); color: var(--river-fg); }

  svg { display: block; width: 100%; height: auto; border-radius: var(--radius-sm); background: var(--demo-stage); cursor: pointer; }
  svg path { fill: var(--ink-sea); stroke: var(--demo-stage); stroke-width: 0.1; }
  svg rect { fill: none; stroke: var(--ink-orange); stroke-width: 3; vector-effect: non-scaling-stroke; }
  .scale { display: flex; align-items: center; gap: 0.5rem; font-size: 0.875rem; white-space: nowrap; color: var(--site-fg-muted); }
  .scale i { width: 6rem; height: 0.7rem; border-radius: 3px; background: linear-gradient(to right, transparent, var(--ink-sea)); box-shadow: 0 0 0 1px var(--demo-card-border); }
  .average strong { font-size: 1.5rem; }

  /* Room for the longest sentence and for four lines of text, so that the sliders below them stay put. */
  @media (max-width: 480px) {
    .says { min-height: 6em; }
    .passage { min-height: calc(4 * 1.9em + 1.5rem); }
  }
  @media (max-width: 360px) {
    .source { padding-inline: 0.75rem; font-size: 0.875rem; }
  }
</style>
