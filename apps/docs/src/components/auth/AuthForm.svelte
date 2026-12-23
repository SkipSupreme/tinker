<script lang="ts">
  import { onMount } from 'svelte';
  import { authRequest, problemIn, problemOf, type AuthResult, type Box, type Problem } from '../../lib/auth-request';
  import { checkSession } from '../../lib/auth-state';
  import { LONGEST_NAME } from '../../lib/name';
  import { authLink } from '../../lib/return-path';
  import { flush } from '../../lib/sync';
  import PasswordField from './PasswordField.svelte';

  export type Mode = 'signin' | 'signup' | 'forgot' | 'reset';
  interface Props {
    mode: Mode;
    /** Where to go afterward. The page has checked that it is on this site. */
    next: string;
    /** Whether `next` came from the link that brought them here. */
    returning: boolean;
    /** From the link in a reset email. */
    token?: string;
    /** Reset emails can be sent. */
    canReset: boolean;
    /** They have just picked a new password. */
    justReset?: boolean;
  }
  const { mode, next, returning, token: fromLink = '', canReset, justReset = false }: Props = $props();

  const WORDS: Record<Mode, { title: string; lede: string; button: string; busy: string }> = {
    signin: { title: 'Welcome back', lede: 'Sign in to pick up where you left off.', button: 'Sign in', busy: 'Signing in' },
    signup: {
      title: 'Make an account',
      lede: 'It is free. Your progress follows you to every device, and questions come back before you forget the answers.',
      button: 'Make my account',
      busy: 'Making your account',
    },
    forgot: { title: 'Reset your password', lede: "Tell us your email and we'll send you a link.", button: 'Send the link', busy: 'Sending' },
    reset: { title: 'Pick a new password', lede: "You'll be signed out everywhere, and then you sign in with the new one.", button: 'Save it', busy: 'Saving' },
  };
  const words = $derived(WORDS[mode]);

  let email = $state('');
  let password = $state('');
  let name = $state('');
  /** Until this script runs, the browser would submit the form by itself. */
  let ready = $state(false);
  let busy = $state(false);
  let sent = $state(false);
  // svelte-ignore state_referenced_locally (a new link is a new page)
  let token = fromLink;
  let problem = $state<Problem | null>(null);
  /** What a box about which something is wrong points at. */
  const wrong = (box: Box) => (problem?.boxes.includes(box) ? 'problem' : undefined);

  const link = (to: Mode) => authLink(to, returning ? next : null);

  onMount(() => {
    ready = true;
    if (mode !== 'reset') return;
    // Keeps the token off a shared screen and out of the browser's history, but
    // not out of a reload.
    if (token) history.replaceState({ token }, '', link('reset'));
    else token = (history.state as { token?: string } | null)?.token ?? '';
  });

  const ask = (): Promise<AuthResult> => {
    if (mode === 'signin') return authRequest('/sign-in/email', { email, password });
    if (mode === 'signup') return authRequest('/sign-up/email', { email, password, name: name.trim() || email.split('@')[0] });
    if (mode === 'forgot') return authRequest('/request-password-reset', { email });
    return authRequest('/reset-password', { newPassword: password, token });
  };

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget as HTMLFormElement;
    const fail = (what: Problem) => {
      problem = what;
      busy = false;
      const [box] = what.boxes;
      if (box) form.querySelector<HTMLInputElement>(`#${box}`)?.focus();
    };
    problem = problemIn(form);
    if (problem) return fail(problem);
    busy = true;
    const result = await ask();
    if (!result.ok) {
      fail(result);
    } else if (mode === 'forgot') {
      sent = true;
      busy = false;
    } else if (mode === 'reset') {
      location.assign('/auth?mode=signin&reset=done');
    } else if ((await checkSession()) === null) {
      // The password was right, and the browser threw the cookie away.
      fail(problemOf('NO_COOKIE'));
    } else {
      // What they did before signing in goes with them. The next page picks up what doesn't make it in time.
      await Promise.race([flush(), new Promise((go) => setTimeout(go, 3000))]);
      location.assign(next);
    }
  }
</script>

<section class="card">
  {#if sent}
    <h1>Check your email</h1>
    <p class="lede" role="status">If there is an account for <strong>{email}</strong>, a link is on its way. It works for an hour.</p>
    <p class="other">Nothing there? Look in spam, or <button type="button" class="button quiet" onclick={() => (sent = false)}>try again</button>.</p>
  {:else}
    <h1>{words.title}</h1>
    <p class="lede">{justReset ? 'Your new password is saved. Sign in with it.' : words.lede}</p>

    <!-- `post`, so that no browser ever puts a password in the address. -->
    <form method="post" novalidate onsubmit={submit}>
      {#if mode !== 'reset'}
        <div class="field">
          <label for="email">Email</label>
          <input
            id="email"
            class="textbox"
            type="email"
            name="email"
            autocomplete="username"
            autocapitalize="off"
            spellcheck="false"
            required
            readonly={busy}
            aria-invalid={!!wrong('email')}
            aria-describedby={wrong('email')}
            bind:value={email}
          />
        </div>
      {/if}
      {#if mode !== 'forgot'}
        <PasswordField
          id="password"
          label={mode === 'reset' ? 'New password' : 'Password'}
          autocomplete={mode === 'signin' ? 'current-password' : 'new-password'}
          readonly={busy}
          wrong={wrong('password')}
          bind:value={password}
        />
      {/if}
      {#if mode === 'signup'}
        <div class="field">
          <label for="name">Name <span>(optional, goes on your certificates)</span></label>
          <input id="name" class="textbox" type="text" name="name" autocomplete="name" maxlength={LONGEST_NAME} readonly={busy} bind:value={name} />
        </div>
      {/if}
      <div role="alert">
        {#if problem}
          <p class="problem" id="problem">
            {problem.says}
            {#if problem.code.startsWith('USER_ALREADY_EXISTS')}<a href={link('signin')}>Sign in instead</a>{/if}
            {#if problem.code === 'INVALID_TOKEN' && canReset}<a href={link('forgot')}>Ask for a new one</a>{/if}
          </p>
        {/if}
      </div>
      <button class="button go" disabled={!ready} aria-disabled={busy}>{busy ? words.busy : words.button}</button>
    </form>

    <p class="other">
      {#if mode === 'signin'}
        New here? <a href={link('signup')}>Make an account</a>
        {#if canReset}<br /><a href={link('forgot')}>Forgot your password?</a>{/if}
      {:else if mode === 'signup'}
        Already have one? <a href={link('signin')}>Sign in</a>
      {:else}
        <a href={link('signin')}>Back to sign in</a>
      {/if}
    </p>
  {/if}
</section>

<style>
  .card {
    max-width: 26rem;
    margin: clamp(0rem, 6vh, 4rem) auto;
  }
  h1 { margin: 0 0 0.5rem; font-size: clamp(1.8rem, 5vw, 2.3rem); }
  .lede { margin: 0 0 1.75rem; color: var(--site-fg-muted); overflow-wrap: anywhere; }
  .lede strong { color: var(--site-fg); }
  form { display: grid; gap: 1.1rem; }
  .field { display: grid; gap: 0.35rem; }
  .button:disabled { opacity: 1; cursor: default; }
  label { font-weight: 600; }
  label span { font-weight: 400; color: var(--site-fg-muted); }
  input { width: 100%; }
  .problem { margin: 0; color: var(--site-error); }
  .other { margin: 1.75rem 0 0; line-height: 2; color: var(--site-fg-muted); }
</style>
