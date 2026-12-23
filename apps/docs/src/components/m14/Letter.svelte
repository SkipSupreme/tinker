<script lang="ts">
  /** A character in the middle of a sentence. One you can't see, or would take for punctuation, goes by its name. */
  import { NAMES } from './letters';

  interface Props {
    is: string;
    /** It's the first word of the sentence. */
    first?: boolean;
  }
  let { is, first = false }: Props = $props();
  const name = $derived(NAMES[is]);
</script>

{#if name}{first ? name[0].toUpperCase() + name.slice(1) : name}{:else}<b>{is}</b>{/if}

<style>
  b { font-family: var(--font-mono); }
</style>
