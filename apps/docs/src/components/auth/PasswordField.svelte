<script lang="ts">
  interface Props {
    label: string;
    value: string;
    /** `current-password` or `new-password`, so password managers know what to do. */
    autocomplete: 'current-password' | 'new-password';
    id: string;
    readonly?: boolean;
  }
  let { label, value = $bindable(), autocomplete, id, readonly = false }: Props = $props();
  let shown = $state(false);
  const isNew = $derived(autocomplete === 'new-password');
</script>

<div class="field">
  <label for={id}>{label}</label>
  <div class="box">
    <input
      {id}
      type={shown ? 'text' : 'password'}
      name={autocomplete}
      {autocomplete}
      required
      {readonly}
      minlength={isNew ? 8 : undefined}
      maxlength="128"
      autocapitalize="off"
      spellcheck="false"
      aria-describedby={isNew ? `${id}-rule` : undefined}
      bind:value
    />
    <button type="button" aria-pressed={shown} aria-label="Show password" onclick={() => (shown = !shown)}>{shown ? 'Hide' : 'Show'}</button>
  </div>
  {#if isNew}<p id="{id}-rule">At least 8 characters.</p>{/if}
</div>

<style>
  .field { display: grid; gap: 0.35rem; }
  label { font-weight: 600; }
  .box { position: relative; }
  input {
    width: 100%;
    min-height: 48px;
    padding: 0 4.5rem 0 0.9rem;
    border: 1.5px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--input-bg);
    color: var(--site-fg);
  }
  button {
    position: absolute;
    inset: 0 0 0 auto;
    padding: 0 1rem;
    border: 0;
    background: none;
    color: var(--river);
    font-weight: 600;
    cursor: pointer;
  }
  p { margin: 0; font-size: 0.9rem; color: var(--site-fg-muted); }
</style>
