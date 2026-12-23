<script lang="ts">
  import { onMount } from 'svelte';
  import { prefersStillness } from '../../lib/celebrate';
  import { CREDITS, RUNS, TOTAL, type Shader } from '../../lib/m18/credits';
  import { seededRng, SOURCES, type CheckpointMeta } from '../../lib/m18/engine';
  import { openFile, openModel, referenceModel, type OpenModel } from '../../lib/m18/model';
  import { write } from '../../lib/m18/sampler';
  import { savedModel } from '../../lib/m18/saved';
  import { decode, encode } from '../../lib/m18/text';

  const SPEED = 46; // pixels a second, about two lines
  const PACE = 55; // milliseconds between letters
  const PROMPT = 'ROMEO:\n';

  let widget: HTMLElement;
  let screen: HTMLElement;
  /** What the learner's own file says about itself. */
  let mine = $state.raw<CheckpointMeta | null>(null);
  let text = $state(PROMPT);
  let isMissing = $state(false);
  /** Somebody has started the credits, so the model may start as well. */
  let hasBegun = $state(false);
  let isDone = $state(false);
  let isRolling = $state(false);
  let isOver = $state(false);
  let reading = $state<Shader | null>(null);

  onMount(() => {
    let model: OpenModel | null = null;
    let isGone = false;
    let isSeen = false;
    const watch = new IntersectionObserver(([entry]) => (isSeen = entry.isIntersecting));
    watch.observe(widget);
    const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

    void (async () => {
      const saved = await savedModel();
      // One that won't open was saved by an older version of the course.
      const own = saved && (await openFile(saved.file).catch(() => null));
      if (own) mine = own.meta;
      const { weights } = own ?? (await referenceModel());
      while (!isGone && !hasBegun) await wait(200);
      if (isGone) return;
      model = await openModel(weights);
      const still = prefersStillness();
      for await (const { id } of write(model.next, encode(PROMPT), still ? 200 : Infinity, { temperature: 0.8, topK: 65, topP: 1 }, seededRng('credits'))) {
        if (isGone) break;
        text += decode([id]);
        // Whole lines go, so the ones on screen don't move. A bad model may never end one.
        if (text.length > 900) text = text.slice(text.indexOf('\n', 300) + 1 || 300);
        if (!still) await wait(PACE);
        while (!isGone && !isSeen) await wait(400);
      }
      isDone = true;
    })()
      .catch((e) => {
        console.error(e);
        isMissing = true;
      })
      .finally(() => model?.close());

    return () => {
      isGone = true;
      isRolling = false;
      watch.disconnect();
    };
  });

  function roll(): void {
    hasBegun = true;
    if (isOver) screen.scrollTop = 0;
    isOver = false;
    isRolling = true;
    reading = null;
    let y = screen.scrollTop;
    let before = performance.now();
    requestAnimationFrame(function frame(now) {
      if (!isRolling) return;
      y += (Math.min(100, now - before) / 1000) * SPEED;
      before = now;
      screen.scrollTop = y;
      isOver = y >= screen.scrollHeight - screen.clientHeight;
      if (isOver) isRolling = false;
      else requestAnimationFrame(frame);
    });
  }
  const stop = () => (isRolling = false);

  const count = (n: number) => n.toLocaleString('en-US');
  const times = (n: number) => (n === 1 ? 'once' : `${n} times`);
  /** A shader's lines, each split where its comment starts. */
  const lines = (shader: Shader) =>
    SOURCES[shader].trimEnd().split('\n').map((line) => {
      const at = line.indexOf('//');
      return at < 0 ? [line, ''] : [line.slice(0, at), line.slice(at)];
    });
</script>

<div class="widget at-night" bind:this={widget}>
  <figure>
    <figcaption>{isMissing ? "The model didn't load, so the credits roll without it" : !hasBegun ? `${mine ? 'Your' : 'Our'} model has one more page in it` : `${mine ? 'Your' : 'Our'} model ${isDone ? 'wrote this' : 'is still writing'}`}</figcaption>
    <p>{text}</p>
  </figure>

  <!-- Any sign of the reader's own hand on it stops the roll. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="screen" role="region" aria-label="The credits" tabindex="0" bind:this={screen} onscroll={() => (hasBegun = true)} onwheel={stop} ontouchmove={stop} onpointerdown={stop} onkeydown={stop}>
    <p class="intro">One training step runs these {Object.keys(RUNS).length} small programs {TOTAL.usual} times, and {TOTAL.rescaling} more when it has to shorten the step. Pick one to read its code.</p>
    {#each CREDITS as { title, parts } (title)}
      <p class="act">{title}</p>
      {#each parts as { job, shaders, idea, lesson } (job)}
        <div class="credit">
          <p class="job">{job}</p>
          <div>
            {#if idea}<p class="who">{idea}</p>{/if}
            <p class="files">
              {#each shaders as shader (shader)}
                <span><button type="button" aria-expanded={reading === shader} onclick={() => (reading = reading === shader ? null : shader)}>{shader}</button> {times(RUNS[shader])}</span>
              {/each}
            </p>
            {#if lesson}<a href="/lessons/{lesson.slug}/">{lesson.title}</a>{/if}
          </div>
          {#if reading && shaders.includes(reading)}
            <pre>{#each lines(reading) as [code, comment], i (i)}{code}<i>{comment}</i>{'\n'}{/each}</pre>
          {/if}
        </div>
      {/each}
    {/each}
    <p class="act">And</p>
    <div class="credit">
      <p class="job">Words</p>
      <div><p class="who">William Shakespeare</p><p>gathered into one file by Andrej Karpathy</p></div>
    </div>
    <div class="credit">
      <p class="job">Recipe</p>
      <div><p class="who">nanoGPT</p><p>by Andrej Karpathy, made smaller</p></div>
    </div>
    <div class="end">
      <p>Trained by</p>
      <p class="you">You</p>
      {#if mine}
        <p>Seed "{mine.seed}", {count(mine.iter)} steps, loss {mine.valLoss.toFixed(2)}</p>
      {:else}
        <p>Your model isn't in this browser. <a href="/lessons/press-start/">Train it</a></p>
      {/if}
    </div>
  </div>

  <button type="button" class="button plain" onclick={() => (isRolling ? stop() : roll())}>
    {isRolling ? 'Hold it there' : isOver ? 'Roll them again' : 'Roll the credits'}
  </button>
</div>

<style>
  .widget {
    display: grid;
    gap: 1rem;
    padding: clamp(1rem, 3vw, 1.5rem);
    border: 1px solid var(--demo-card-border);
    border-radius: var(--radius-card);
    background: var(--site-bg);
    color: var(--site-fg);
    box-shadow: var(--shadow-card);
  }
  .widget > * { min-width: 0; }
  .widget p { margin: 0; }
  .widget a { color: var(--river); }
  figure { margin: 0; }
  figcaption { font-size: 0.875rem; color: var(--site-fg-muted); }
  /* The newest line sits at the bottom, and older ones leave at the top. */
  figure p {
    display: flex;
    flex-direction: column;
    justify-content: end;
    height: 6.4em;
    overflow: hidden;
    font-family: var(--font-display);
    font-size: 1.125rem;
    line-height: 1.6;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .screen {
    position: relative;
    height: clamp(22rem, 60vh, 32rem);
    padding-block: 2rem;
    overflow-y: auto;
    overscroll-behavior: contain;
    border-block: 1px solid var(--demo-card-border);
    mask-image: linear-gradient(transparent, var(--site-fg) 2rem, var(--site-fg) calc(100% - 2rem), transparent);
  }
  .widget .intro { max-width: 34ch; margin-inline: auto; text-align: center; text-wrap: balance; color: var(--site-fg-muted); }
  .widget .act { margin: 3rem 0 1.25rem; font-family: var(--font-display); font-size: 1.5rem; font-weight: 600; text-align: center; }
  .credit { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0.25rem 1.75rem; padding-block: 0.9rem; line-height: 1.45; }
  .job { text-align: right; color: var(--site-fg-muted); }
  .who { font-weight: 650; }
  .files { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 0.6rem; color: var(--site-fg-muted); font-size: 0.875rem; }
  .files button {
    min-width: 0;
    min-height: 32px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink-orange-text);
    font-family: var(--font-mono);
    font-size: 0.875rem;
    text-decoration: underline;
    text-decoration-thickness: 1px;
    text-underline-offset: 3px;
    text-align: inherit;
    overflow-wrap: anywhere;
    cursor: pointer;
  }
  .files span { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: 0 0.6rem; min-width: 0; justify-content: inherit; }
  pre { grid-column: 1 / -1; margin: 0.5rem 0 0; font-size: 0.8125rem; white-space: pre-wrap; overflow-wrap: anywhere; }
  pre i { font-style: normal; color: var(--site-fg-muted); }
  .end { display: grid; gap: 0.25rem; padding-block: 5rem 8rem; text-align: center; color: var(--site-fg-muted); }
  .you { font-family: var(--font-display); font-size: 3.5rem; font-weight: 600; line-height: 1.2; color: var(--site-fg); }
  .button { justify-self: center; }
  @media (max-width: 560px) {
    .credit { grid-template-columns: minmax(0, 1fr); text-align: center; }
    .job { text-align: center; }
    .files { justify-content: center; }
    .files button { min-height: 44px; }
    pre { text-align: left; font-size: 0.75rem; }
  }
</style>
