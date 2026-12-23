<script lang="ts">
  import { tick } from 'svelte';
  import { isAuthed } from '../../lib/auth-state';
  import { createSession, nextItem, recordAnswer, result, type DiagnosticSession, type PlacementResult } from '../../lib/diagnostic/engine';
  import { ITEMS } from '../../lib/diagnostic/items';
  import { play } from '../../lib/sound';
  import { LS_KEY } from '../../lib/storage-keys';
  import DiagnosticResult, { type Modules } from './DiagnosticResult.svelte';

  const { modules }: { modules: Modules } = $props();

  let session = $state<DiagnosticSession | null>(null);
  let picked = $state<number | null>(null);
  let heading: HTMLHeadingElement | undefined = $state();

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
    session = createSession(shuffle(ITEMS).map((it) => ({ ...it, choices: shuffle(it.choices) })));
    picked = null;
    void focusHeading();
  }

  function answer(correct: boolean) {
    if (!session || !question) return;
    session = recordAnswer(session, question, correct);
    picked = null;
    play('tick');
    if (session.done) void save(result(session));
    void focusHeading();
  }

  async function save(r: PlacementResult) {
    const body = JSON.stringify({
      course_slug: 'ml-math',
      entry_module: r.entryModule,
      entry_level: r.entryLevel,
      items_answered: r.itemsAnswered,
      strands: r.strands,
      frontier: r.frontier,
      taken_at: new Date().toISOString(),
    });
    try {
      // sync.ts moves this into an account, now or whenever they make one.
      localStorage.setItem(LS_KEY.placement, body);
      if (!(await isAuthed())) return;
      const res = await fetch('/api/placement', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body });
      if (res.ok) localStorage.removeItem(LS_KEY.placement);
    } catch {
      /* they can still see the result */
    }
  }

  function onkeydown(e: KeyboardEvent) {
    if (!question || e.metaKey || e.ctrlKey || e.altKey) return;
    const n = Number(e.key);
    if (n >= 1 && n <= question.choices.length) picked = n - 1;
  }
</script>

<svelte:window {onkeydown} />

<div class="quiz">
  {#if placement}
    <DiagnosticResult result={placement} {modules} onretake={start} bind:heading />
  {:else if question && session}
    <p class="count">Question {session.answered.length + 1}</p>
    <h1 class="question" tabindex="-1" bind:this={heading}>{question.prompt}</h1>
    <form
      data-single="true"
      onsubmit={(e) => {
        e.preventDefault();
        if (picked !== null) answer(!!question.choices[picked].correct);
      }}
    >
      {#each question.choices as choice, i (choice.text)}
        <button type="button" class="option" aria-pressed={picked === i} onclick={() => (picked = i)}>
          <span class="option-mark" aria-hidden="true"></span>
          <span class="option-text">{choice.text}</span>
        </button>
      {/each}
      <div class="go-on">
        <button class="button go" disabled={picked === null}>Next</button>
        <button type="button" class="button quiet" onclick={() => answer(false)}>I don't know this one</button>
      </div>
    </form>
  {:else}
    <h1>Find your level</h1>
    <p class="lede">
      Four to nine questions. They get harder or easier depending on how you do, and at the end you get a place to start.
      There is no timer and no score.
    </p>
    <p class="lede">If you don't know one, say so. A lucky guess only lands you somewhere too hard.</p>
    <div class="go-on">
      <button type="button" class="button go" onclick={start}>Start the quiz</button>
      <a class="button plain" href="/lessons">Show me the course instead</a>
    </div>
  {/if}
</div>

<style>
  .quiz { max-width: 42rem; margin: 0 auto; }
  h1 { font-weight: 700; outline: none; }
  .question { margin: 0 0 1.5rem; font-size: clamp(1.4rem, 4vw, 1.9rem); line-height: 1.3; letter-spacing: -0.01em; }
  .count { margin: 0 0 0.5rem; color: var(--site-fg-muted); }
  .lede { max-width: 56ch; font-size: 1.125rem; }
  .go-on { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.5rem; margin-top: 1.75rem; }
</style>
