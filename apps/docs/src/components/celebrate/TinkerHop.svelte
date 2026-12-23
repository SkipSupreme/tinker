<script lang="ts">
  /** The otter at the end of a lesson. He hops when it is finished, and wears a cap for a whole module. */
  import OtterFigure from '../brand/OtterFigure.svelte';
  import { TINKER_EVENT } from '../../lib/events';

  const { cap = false }: { cap?: boolean } = $props();
  let hops = $state(0);

  $effect(() => {
    const hop = () => (hops += 1);
    window.addEventListener(TINKER_EVENT.celebrate, hop);
    return () => window.removeEventListener(TINKER_EVENT.celebrate, hop);
  });
</script>

{#key hops}
  <div class="hop" class:hopping={hops > 0}>
    <OtterFigure height="150px" {cap} />
  </div>
{/key}

<style>
  .hop {
    flex: none;
    transform-origin: 50% 100%;
  }
  .hopping { animation: hop 900ms var(--ease-out); }
  @keyframes hop {
    0%, 45%, 100% { transform: none; }
    10%, 55% { transform: scale(1.05, 0.93); }
    25% { transform: translateY(-30px) rotate(-5deg); }
    72% { transform: translateY(-20px) rotate(4deg); }
  }
  @media (prefers-reduced-motion: reduce) {
    .hopping { animation: none; }
  }
</style>
