<script lang="ts">
  import { tick } from 'svelte';
  import { createSession, nextItem, recordAnswer, result, type DiagnosticSession, type PlacementResult } from '../../lib/diagnostic/engine';
  import type { DiagnosticItem } from '../../lib/diagnostic/items';
  import { COURSE } from '../../lib/course-id';
  import { radioAfter } from '../../lib/radios';
  import { play } from '../../lib/sound';
  import { flush } from '../../lib/sync';
  import { write } from '../../lib/work';
  import DiagnosticResult, { type Modules } from './DiagnosticResult.svelte';

  interface Props {
    modules: Modules;
    /** With their text as HTML. */
    questions: DiagnosticItem[];
  }
  const { modules, questions }: Props = $props();

  let session = $state<DiagnosticSession | null>(null);
  let picked = $state<number | null>(null);
  let heading: HTMLHeadingElement | undefined = $state();
  const options: HTMLButtonElement[] = $state([]);

  const question = $derived(session && nextItem(session));
  const placement = $derived(session?.done ? result(session) : null);

  function shuffle<T>(list: readonly T[]): T[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /** Screen readers and the keyboard follow the page to the new question. */
  async function focusHeading() {
    await tick();
    heading?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }

  function start() {
    // The options are written right answer first, so they are shuffled too.
    session = createSession(shuffle(questions).map((it) => ({ ...it, choices: shuffle(it.choices) })));
    picked = null;
    void focusHeading();
  }

  function pick(i: number) {
    picked = i;
    play('tick');
  }
  function onkeydown(e: KeyboardEvent, at: number) {
    const to = radioAfter(e, at, question!.choices.length);
    if (to === null) return;
    pick(to);
    options[to].focus();
  }

  function answer(correct: boolean) {
    if (!session || !question) return;
    session = recordAnswer(session, question, correct);
    picked = null;
    if (session.done) save(result(session));
    void focusHeading();
  }

  function save(r: PlacementResult) {
    write('placement', COURSE, {
      course_slug: COURSE,
      entry_module: r.entryModule,
      entry_level: r.entryLevel,
      items_answered: r.itemsAnswered,
      strands: r.strands,
      frontier: r.frontier,
      taken_at: new Date().toISOString(),
    });
    void flush();
  }
</script>

<div class="quiz">
  {#if placement}
    <DiagnosticResult result={placement} {modules} onretake={start} bind:heading />
  {:else if question && session}
    <p class="count">Question {session.answered.length + 1}</p>
    <form
      class="question-panel"
      data-single="true"
      onsubmit={(e) => {
        e.preventDefault();
        if (picked !== null) answer(!!question.choices[picked].correct);
      }}
    >
      <h1 id="quiz-question" tabindex="-1" bind:this={heading}>{@html question.prompt}</h1>
      <div role="radiogroup" aria-labelledby="quiz-question">
        {#each question.choices as choice, i (choice.text)}
          <button
            type="button"
            class="option"
            role="radio"
            aria-checked={picked === i}
            tabindex={i === (picked ?? 0) ? 0 : -1}
            bind:this={options[i]}
            onclick={() => pick(i)}
            onkeydown={(e) => onkeydown(e, i)}
          >
            <span class="option-mark" aria-hidden="true"></span>
            <span class="option-text">{@html choice.text}</span>
          </button>
        {/each}
      </div>
      <div class="go-on">
        <button class="button go" disabled={picked === null}>Next</button>
        <button type="button" class="button quiet" onclick={() => answer(false)}>I don't know this one</button>
      </div>
    </form>
  {:else}
    <h1>Find your level</h1>
    <p class="lede">
      Six to nine questions. They get harder or easier depending on how you do, and at the end you get a place to start.
      There is no timer and no score.
    </p>
    <p class="lede">If you don't know one, say so. A lucky guess only lands you somewhere too hard.</p>
    <div class="go-on">
      <button type="button" class="button go" onclick={start}>Start the quiz</button>
      <a class="button plain" href="/lessons/">Go to the course instead</a>
    </div>
  {/if}
</div>

<style>
  .quiz { max-width: 42rem; margin: 0 auto; }
  h1 { outline: none; }
  .count { margin: 0 0 0.75rem; color: var(--site-fg-muted); }
  /* A question looks like the ones in lessons. */
  .question-panel h1 {
    margin: 0 0 1.25rem;
    font-family: var(--font-body);
    font-size: 1.25rem;
    font-weight: 600;
    line-height: 1.5;
    letter-spacing: 0;
  }
  .question-panel .go-on { align-items: center; gap: 0.75rem 1.5rem; margin-top: 1.25rem; }
  .lede { max-width: 56ch; font-size: 1.125rem; }
</style>
