<script lang="ts">
  /** The otter on a page where nothing else is going on. Poke it. */
  import OtterFigure from './OtterFigure.svelte';
  import { burst } from '../../lib/confetti';
  import { eggs } from '../../lib/easterEggs.svelte';
  import { prefersStillness } from '../../lib/celebrate';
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

  function hop() {
    if (!button) return;
    woken = true;
    burst(button, eggs.countPoke() ? { count: 28, spread: 1.6 } : { count: 10, spread: 1.1 });
    if (prefersStillness()) return;
    button.animate(
      [
        { transform: 'scale(1.05, 0.93)' },
        { transform: 'translateY(-34px) rotate(-5deg)', offset: 0.4 },
        { transform: 'scale(1.04, 0.96)', offset: 0.82 },
        { transform: 'none' },
      ],
      { duration: 520, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    );
  }

  $effect(() => eggs.listen(hop));
</script>

<button
  type="button"
  bind:this={button}
  aria-label="Poke the otter"
  onclick={() => {
    play('jump');
    hop();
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
