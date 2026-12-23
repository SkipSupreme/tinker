<script lang="ts">
  import { onMount } from 'svelte';
  import { authRequest, problemIn, type Box, type Problem } from '../../lib/auth-request';
  import PasswordField from './PasswordField.svelte';

  let current = $state('');
  let fresh = $state('');
  /** Until this script runs, the browser would submit the form by itself. */
  let ready = $state(false);
  let busy = $state(false);
  let saved = $state(false);
  let problem = $state<Problem | null>(null);
  const wrong = (box: Box) => (problem?.boxes.includes(box) ? 'password-problem' : undefined);

  onMount(() => void (ready = true));

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    saved = false;
    const form = e.currentTarget as HTMLFormElement;
    problem = problemIn(form);
    if (!problem) {
      busy = true;
      const result = await authRequest('/change-password', { currentPassword: current, newPassword: fresh, revokeOtherSessions: true });
      busy = false;
      if (!result.ok) problem = result;
      else {
        saved = true;
        current = fresh = '';
      }
    }
    if (problem?.boxes.length) form.querySelector<HTMLInputElement>(wrong('current-password') ? '#current-password' : '#new-password')!.focus();
  }
</script>

<form method="post" novalidate onsubmit={submit}>
  <PasswordField id="current-password" label="Current password" autocomplete="current-password" readonly={busy} wrong={wrong('current-password')} bind:value={current} />
  <PasswordField id="new-password" label="New password" autocomplete="new-password" readonly={busy} wrong={wrong('password')} bind:value={fresh} />
  <div class="end">
    <button class="button plain" disabled={!ready} aria-disabled={busy}>{busy ? 'Saving' : 'Change password'}</button>
    <p role="status" id="password-problem" class:failed={problem}>{saved ? "Saved. You're signed out everywhere else." : (problem?.says ?? '')}</p>
  </div>
</form>

<style>
  form { display: grid; gap: 1.1rem; max-width: 24rem; }
  .end { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1rem; }
  .button:disabled { opacity: 1; cursor: default; }
  p { margin: 0; }
  .failed { color: var(--site-error); }
</style>
