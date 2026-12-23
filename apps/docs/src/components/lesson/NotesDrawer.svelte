<script lang="ts">
  /** The learner's own notes on this lesson. Every letter is safe in this browser, and goes to their account a moment later. */
  import { onMount, tick } from 'svelte';
  import { onSession } from '../../lib/auth-state';
  import { ask, flush } from '../../lib/sync';
  import { noteArrived, read, typeNote, watch } from '../../lib/work';

  const { lessonSlug }: { lessonSlug: string } = $props();
  const SEND_AFTER_MS = 800;

  let user = $state<string | null>(null);
  let open = $state(false);
  let text = $state('');
  /** The account has these words. */
  let sent = $state(true);
  /** The last try to send them didn't work. */
  let stuck = $state(false);
  let load = $state<'loading' | 'failed' | 'done'>('loading');
  /** Nothing is here yet, so there may be notes that we can't show. */
  let empty = $state(true);
  let button: HTMLButtonElement | undefined = $state();
  let panel: HTMLDivElement | undefined = $state();
  let box: HTMLTextAreaElement | undefined = $state();
  let timer: ReturnType<typeof setTimeout> | undefined;

  function look() {
    const note = user === null ? null : read('note', lessonSlug, user);
    [text, sent, empty] = [note?.data.text ?? '', note?.sent ?? true, note === null];
    if (sent) stuck = false;
  }

  onMount(() => {
    onSession((now) => {
      user = now?.id ?? null;
      if (!user) open = false;
      look();
    });
    return watch('note', look);
  });

  function type() {
    typeNote(user!, lessonSlug, text);
    clearTimeout(timer);
    timer = setTimeout(send, SEND_AFTER_MS);
  }
  async function send() {
    clearTimeout(timer);
    const arrived = await flush();
    stuck = !arrived && user !== null && !(read('note', lessonSlug, user)?.sent ?? true);
  }

  /** Another device can have changed them since last time, so this asks every time they open. */
  async function get(whose: string) {
    load = 'loading';
    const { status, said } = await ask(whose, 'GET', `/api/notes/${encodeURIComponent(lessonSlug)}`);
    if (whose !== user) return;
    load = status === 200 ? 'done' : 'failed';
    if (status !== 200) return;
    const { body, updatedAt } = said as { body: string; updatedAt: string | null };
    noteArrived(whose, lessonSlug, body, updatedAt);
    look();
    await tick();
    // Only if they haven't gone somewhere else meanwhile.
    if (document.activeElement === panel) box?.focus();
  }

  async function show() {
    open = true;
    look();
    if (user) void get(user);
    await tick();
    (box?.disabled ? panel : box)?.focus();
  }
  async function hide() {
    open = false;
    if (!sent) void send();
    await tick();
    button?.focus();
  }
</script>

{#if user && !open}
  <button type="button" class="opener" bind:this={button} onclick={show}>Notes{#if stuck}<span>, not in your account yet</span>{/if}</button>
{/if}

{#if open}
  <div class="panel" role="dialog" tabindex="-1" aria-labelledby="notes-title" bind:this={panel} onkeydown={(e) => e.key === 'Escape' && hide()}>
    <header>
      <h2 id="notes-title">Your notes</h2>
      <button type="button" class="button quiet" onclick={hide}>Close</button>
    </header>
    <textarea
      bind:this={box}
      bind:value={text}
      oninput={type}
      disabled={load === 'loading' && empty}
      maxlength="20000"
      aria-label="Notes"
      placeholder="These aren't shown to anybody else."
    ></textarea>
    <p role="status">
      {#if stuck}These are safe in this browser. They go to your account when there's a connection.
      {:else if load === 'loading' && empty}Getting your notes
      {:else if load === 'failed'}The newest version didn't load. What you write is added to it.
        <button type="button" class="button quiet" onclick={() => user && get(user)}>Try again</button>
      {:else if sent && text}Saved
      {:else}They save as you type.{/if}
    </p>
  </div>
{/if}

<style>
  .opener,
  .panel {
    position: fixed;
    right: max(1rem, env(safe-area-inset-right));
    bottom: max(1rem, env(safe-area-inset-bottom));
    z-index: 8;
    border: 1px solid var(--site-border);
    background: var(--demo-card);
    color: var(--site-fg);
    box-shadow: var(--shadow-md);
  }
  .opener {
    min-height: 44px;
    padding: 0 1.25rem;
    border-radius: var(--radius-pill);
    font-weight: 600;
    cursor: pointer;
  }
  .opener:hover { border-color: var(--river); }
  .opener span { font-weight: 400; color: var(--site-fg-muted); }
  /* A phone is too narrow for this and the otter's offer side by side. */
  @media (max-width: 460px) {
    :global(body:has([data-hint-offer])) :is(.opener, .panel) { bottom: 5.5rem; }
  }
  .panel {
    display: flex;
    flex-direction: column;
    width: min(24rem, calc(100vw - 2rem));
    height: min(26rem, 60dvh);
    border-radius: var(--radius-card);
    outline: none;
    overflow: hidden;
  }
  header { display: flex; align-items: center; justify-content: space-between; padding: 0.5rem 1.25rem 0; }
  h2 { margin: 0; font-size: 1.15rem; }
  textarea {
    flex: 1;
    width: 100%;
    padding: 0.5rem 1.25rem;
    border: 0;
    outline-offset: -2px;
    background: none;
    color: inherit;
    line-height: 1.55;
    resize: none;
  }
  p { margin: 0; padding: 0.5rem 1.25rem 0.75rem; font-size: 0.9rem; color: var(--site-fg-muted); }
  @media print { .pill, .panel { display: none; } }
</style>
