<script lang="ts">
  /** The otter on a page where nothing else is going on. Poke it. */
  import { hop } from './hop';
  import OtterFigure from './OtterFigure.svelte';
  import { eggs } from '../../lib/easterEggs.svelte';
  import { play } from '../../lib/sound';

  interface Props {
    /** Rendered height, any CSS length. */
    height?: string;
    cap?: boolean;
    asleep?: boolean;
  }
  const { height = '260px', cap = false, asleep = false }: Props = $props();

  let button: HTMLButtonElement | undefined = $state();
  let woken = $state(false);

  function poke() {
    if (!button) return;
    woken = true;
    hop(button, 34);
  }

  $effect(() => eggs.listen(poke));
</script>

<button
  type="button"
  bind:this={button}
  aria-label="Poke the otter"
  onclick={() => {
    play('jump');
    poke();
  }}
>
  <OtterFigure {height} {cap} asleep={asleep && !woken} shades={eggs.sunglasses} />
</button>

<style>
  button {
    padding: 0;
    border: 0;
    background: none;
    line-height: 0;
    transform-origin: 50% 100%;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
</style>
