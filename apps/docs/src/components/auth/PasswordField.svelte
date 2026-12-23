<script lang="ts">
  import { SHORTEST_PASSWORD } from '../../lib/auth-request';

  interface Props {
    label: string;
    value: string;
    /** `current-password` or `new-password`, so password managers know what to do. */
    autocomplete: 'current-password' | 'new-password';
    id: string;
    readonly?: boolean;
    /** The id of the message about what is wrong with it, while something is. */
    wrong?: string;
  }
  let { label, value = $bindable(), autocomplete, id, readonly = false, wrong }: Props = $props();
  let shown = $state(false);
  const isNew = $derived(autocomplete === 'new-password');
</script>

<div class="field">
  <label for={id}>{label}</label>
  <div class="box">
    <input
      {id}
      class="textbox"
      type={shown ? 'text' : 'password'}
      name={autocomplete}
      {autocomplete}
      required
      {readonly}
      maxlength="128"
      autocapitalize="off"
      spellcheck="false"
      aria-invalid={!!wrong}
      aria-describedby={[wrong, isNew && `${id}-rule`].filter(Boolean).join(' ') || undefined}
      bind:value
    />
    <button type="button" onclick={() => (shown = !shown)}>{shown ? 'Hide' : 'Show'}<span class="sr-only"> {label.toLowerCase()}</span></button>
  </div>
  {#if isNew}<p id="{id}-rule">At least {SHORTEST_PASSWORD} characters.</p>{/if}
</div>

<style>
  .field { display: grid; gap: 0.35rem; }
  label { font-weight: 600; }
  .box { position: relative; }
  input { width: 100%; padding-right: 4.5rem; }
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
