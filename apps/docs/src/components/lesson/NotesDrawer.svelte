<script lang="ts">
  /** The learner's own notes on this lesson. They save as you type. */
  import { onMount, tick } from 'svelte';
  import { isAuthed } from '../../lib/auth-state';
  import { Autosave, type SaveStatus } from '../../lib/autosave';

  const { lessonSlug }: { lessonSlug: string } = $props();
  const url = $derived(`/api/notes/${encodeURIComponent(lessonSlug)}`);

  let signedIn = $state(false);
  let open = $state(false);
  let text = $state('');
  let status = $state<'closed' | 'loading' | 'ready' | 'load-failed' | SaveStatus>('closed');
  let button: HTMLButtonElement | undefined = $state();
  let box: HTMLTextAreaElement | undefined = $state();

  const notes = new Autosave(
    (body, { signal, leaving }) =>
      fetch(url, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ body }),
        signal: leaving ? undefined : signal,
        keepalive: leaving,
      }).then((res) => res.ok, () => false),
    (now) => (status = now),
  );

  onMount(() => {
    void isAuthed().then((yes) => (signedIn = yes));
    // Send the last few words on the way out.
    const leave = () => document.visibilityState === 'hidden' && void notes.save({ leaving: true });
    document.addEventListener('visibilitychange', leave);
    return () => document.removeEventListener('visibilitychange', leave);
  });

  async function load() {
    status = 'loading';
    try {
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      text = ((await res.json()) as { body: string }).body;
      notes.reset(text);
      status = 'ready';
      await tick();
      box?.focus();
    } catch {
      status = 'load-failed';
    }
  }

  function show() {
    open = true;
    if (status === 'closed' || status === 'load-failed') void load();
    else void tick().then(() => box?.focus());
  }
  function hide() {
    open = false;
    void notes.save();
    void tick().then(() => button?.focus());
  }
</script>

{#if signedIn && !open}
  <button type="button" class="pill" bind:this={button} onclick={show}>Notes</button>
{/if}

{#if open}
  <div class="panel" role="dialog" tabindex="-1" aria-labelledby="notes-title" onkeydown={(e) => e.key === 'Escape' && hide()}>
    <header>
      <h2 id="notes-title">Your notes</h2>
      <button type="button" class="button quiet" onclick={hide}>Close</button>
    </header>
    <textarea
      bind:this={box}
      bind:value={text}
      oninput={() => notes.type(text)}
      disabled={status === 'loading' || status === 'load-failed'}
      maxlength="20000"
      aria-label="Notes"
      placeholder="Only you can see these."
    ></textarea>
    <p role="status">
      {#if status === 'loading'}Getting your notes
      {:else if status === 'saved'}Saved
      {:else if status === 'load-failed'}Couldn't get your notes. <button type="button" class="button quiet" onclick={load}>Try again</button>
      {:else if status === 'failed'}That didn't save. <button type="button" class="button quiet" onclick={() => notes.save()}>Try again</button>
      {:else}They save as you type.{/if}
    </p>
  </div>
{/if}

<style>
  .pill,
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
  .pill {
    min-height: 44px;
    padding: 0 1.25rem;
    border-radius: var(--radius-pill);
    font-weight: 600;
    cursor: pointer;
  }
  .pill:hover { border-color: var(--river); }
  /* A phone is too narrow for this and the otter's offer side by side. */
  @media (max-width: 460px) {
    :global(body:has([data-hint-offer])) .pill { bottom: 5.5rem; }
  }
  .panel {
    display: flex;
    flex-direction: column;
    width: min(24rem, calc(100vw - 2rem));
    height: min(26rem, 60dvh);
    border-radius: var(--radius-card);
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
