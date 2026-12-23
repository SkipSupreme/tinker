<script lang="ts">
  /** The signed-in learner's menu. "Sign in" is in Nav.astro, which shows until this knows better. */
  import { onMount } from 'svelte';
  import { authRequest } from '../../lib/auth-request';
  import { onSession, signedOut, type SessionUser } from '../../lib/auth-state';
  import { isKept } from '../../lib/storage';
  import { flush } from '../../lib/sync';
  import { hasUnsent } from '../../lib/work';

  /** Long enough for a slow phone. */
  const WAIT_MS = 4_000;

  let user = $state<SessionUser | null>(null);
  let open = $state(false);
  let failed = $state(false);
  /** Some of their work hasn't arrived. They have been told, and can sign out anyway. */
  let warned = $state(false);
  let busy = $state(false);
  let root: HTMLDivElement | undefined = $state();
  let button: HTMLButtonElement | undefined = $state();

  onMount(() => onSession((now) => (user = now)));

  async function signOut() {
    if (busy) return;
    [busy, failed] = [true, false];
    if (!warned) {
      await Promise.race([flush(), new Promise((go) => setTimeout(go, WAIT_MS))]);
      warned = hasUnsent();
    } else warned = false;
    if (!warned) {
      const result = await authRequest('/sign-out');
      failed = !result.ok;
      if (result.ok) {
        signedOut();
        location.assign('/');
        return;
      }
    }
    busy = false;
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !open) return;
    open = false;
    button?.focus();
  }
  const outside = (target: EventTarget | null) => !(target instanceof Node && root?.contains(target));
</script>

<svelte:window onpointerdown={(e) => open && outside(e.target) && (open = false)} />

<div class="user" bind:this={root} {onkeydown} onfocusout={(e) => e.relatedTarget && outside(e.relatedTarget) && (open = false)} role="presentation">
  {#if user}
    <button type="button" class="face" bind:this={button} aria-label="Your account" aria-expanded={open} aria-controls="user-menu" onclick={() => (open = !open)}>
      <span>{(user.name || user.email).charAt(0).toUpperCase()}</span>
    </button>
    {#if open}
      <div class="menu" id="user-menu">
        <p>{user.email}</p>
        <a href="/review/">Review</a>
        <a href="/me/bookmarks/">Saved lessons and notes</a>
        <a href="/me/">Your account</a>
        {#if user.role === 'admin'}<a href="/admin">Admin</a>{/if}
        <button type="button" aria-disabled={busy} onclick={signOut}>{busy ? 'Signing out' : warned ? 'Sign out anyway' : 'Sign out'}</button>
        <div role="alert">
          {#if failed}<p>That didn't work. Check your connection and try again.</p>{/if}
          {#if warned}<p>Some of your latest work isn't in your account yet. {isKept() ? 'It stays in this browser until you sign in here again.' : "This browser can't keep it for you, so it will be gone."}</p>{/if}
        </div>
      </div>
    {/if}
  {/if}
</div>

<style>
  .user { position: relative; }
  .face {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
  }
  .face span {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: var(--river);
    color: var(--river-fg);
    font-weight: 700;
  }
  .menu {
    position: absolute;
    top: calc(100% + 0.5rem);
    right: 0;
    z-index: 20;
    width: max-content;
    min-width: 13rem;
    max-width: calc(100vw - 2rem);
    /* It hangs from the bar, and scrolling the page doesn't bring up what is below the window. */
    max-height: calc(100dvh - var(--nav-height) - 0.5rem);
    overflow-y: auto;
    padding: 0.5rem;
    border: 1px solid var(--site-border);
    border-radius: var(--radius-lg);
    background: var(--demo-card);
    box-shadow: var(--shadow-md);
  }
  .menu p { margin: 0; padding: 0.4rem 0.75rem 0.6rem; font-size: 0.9rem; color: var(--site-fg-muted); overflow-wrap: anywhere; }
  .menu a,
  .menu button {
    display: flex;
    align-items: center;
    width: 100%;
    min-height: 44px;
    padding: 0 0.75rem;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--site-fg);
    text-align: left;
    text-decoration: none;
    cursor: pointer;
  }
  .menu a:hover,
  .menu button:hover { background: var(--site-surface); }
</style>
