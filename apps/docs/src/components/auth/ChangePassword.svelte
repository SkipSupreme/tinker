<script lang="ts">
  import { onMount } from 'svelte';
  import { authRequest } from '../../lib/auth-request';
  import PasswordField from './PasswordField.svelte';

  let current = $state('');
  let fresh = $state('');
  /** Until this script runs, the browser would submit the form by itself. */
  let ready = $state(false);
  let busy = $state(false);
  let says = $state('');
  let failed = $state(false);

  onMount(() => void (ready = true));

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    busy = true;
    says = '';
    const result = await authRequest('/change-password', { currentPassword: current, newPassword: fresh, revokeOtherSessions: true });
    busy = false;
    failed = !result.ok;
    says = result.ok ? 'Saved. Everywhere else you were signed in is signed out.' : result.says;
    if (result.ok) current = fresh = '';
  }
</script>

<form method="post" onsubmit={submit}>
  <PasswordField id="current-password" label="Current password" autocomplete="current-password" readonly={busy} bind:value={current} />
  <PasswordField id="new-password" label="New password" autocomplete="new-password" readonly={busy} bind:value={fresh} />
  <div class="end">
    <button class="button plain" disabled={!ready} aria-disabled={busy}>{busy ? 'Saving' : 'Change password'}</button>
    <p role="status" class:failed>{says}</p>
  </div>
</form>

<style>
  form { display: grid; gap: 1.1rem; max-width: 24rem; }
  .end { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1rem; }
  .button:disabled { opacity: 1; cursor: default; }
  p { margin: 0; }
  .failed { color: var(--site-error); }
</style>
