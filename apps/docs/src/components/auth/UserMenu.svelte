<script lang="ts">
  /** The signed-in learner's menu. "Sign in" is in Nav.astro, which shows until this knows better. */
  import { onMount } from 'svelte';
  import { authRequest } from '../../lib/auth-request';
  import { forgetSignedIn, getSessionUser, type SessionUser } from '../../lib/auth-state';
  import { clearProgress } from '../../lib/local-progress';
  import { sync } from '../../lib/sync';

  let user = $state<SessionUser | null>(null);
  let open = $state(false);
  let failed = $state(false);
  let root: HTMLDivElement | undefined = $state();
  let button: HTMLButtonElement | undefined = $state();

  onMount(() => void getSessionUser().then((u) => (user = u)));

  async function signOut() {
    await sync();
    const result = await authRequest('/sign-out');
    failed = !result.ok;
    if (!result.ok) return;
    forgetSignedIn();
    // It is all in the account. Left here, the next person would start with it.
    clearProgress();
    location.assign('/');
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
        <a href="/review">Review</a>
        <a href="/me/bookmarks">Saved lessons and notes</a>
        <a href="/me">Account</a>
        {#if user.role === 'admin'}<a href="/admin">Admin</a>{/if}
        <button type="button" onclick={signOut}>Sign out</button>
        {#if failed}<p role="alert">That didn't work. Try again.</p>{/if}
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
