<script lang="ts">
  /**
   * The otter, plus everything it can put on. The overlay is drawn in the
   * artwork's own pixels (552 by 956), so it lines up at any size.
   * scripts/brand/build-otter.py makes the image.
   */
  interface Props {
    /** Rendered height, any CSS length. */
    height: string;
    asleep?: boolean;
    shades?: boolean;
    cap?: boolean;
    alt?: string;
    eager?: boolean;
  }
  const { height, asleep = false, shades = false, cap = false, alt = '', eager = false }: Props = $props();
</script>

<span class="otter" class:asleep style:height>
  <img
    src="/otter/otter.webp"
    srcset="/otter/otter-small.webp 276w, /otter/otter.webp 552w"
    sizes="calc({height} * 0.58)"
    width="552"
    height="956"
    {alt}
    draggable="false"
    loading={eager ? 'eager' : 'lazy'}
    decoding="async"
  />
  <svg viewBox="0 0 552 956" aria-hidden="true">
    <g class="lids">
      <ellipse cx="257" cy="125" rx="32" ry="35" transform="rotate(-10 257 125)" />
      <path d="M227 133 q28 21 60 -8" />
      <ellipse cx="387" cy="97" rx="25" ry="28" transform="rotate(-10 387 97)" />
      <path d="M364 106 q22 15 45 -9" />
    </g>
    {#if shades}
      <g class="shades">
        <path d="M218 112 q4 -20 46 -21 q36 0 36 24 q0 46 -40 50 q-38 2 -42 -53 Z" />
        <path d="M352 86 q4 -20 40 -20 q42 0 42 30 q0 34 -30 34 q-44 -2 -52 -44 Z" />
        <path class="glint" d="M234 112 l22 -10 M368 82 l20 -9" />
      </g>
    {/if}
    {#if cap}
      <g class="cap" transform="rotate(-12 307 30)">
        <path d="M236 14 h142 v30 q-71 26 -142 0 Z" />
        <path d="M307 -52 L432 -6 L307 40 L182 -6 Z" />
        <path class="tassel" d="M307 -6 L404 8 L406 66" />
        <circle class="tassel-end" cx="406" cy="72" r="10" />
      </g>
    {/if}
  </svg>
</span>

<style>
  .otter {
    position: relative;
    display: inline-block;
    aspect-ratio: 552 / 956;
  }
  img,
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    max-width: none;
  }
  svg {
    overflow: visible;
    pointer-events: none;
  }
  .lids {
    opacity: 0;
    animation: blink 5.6s step-end infinite;
  }
  .lids ellipse {
    fill: var(--otter-fur);
  }
  .lids path {
    fill: none;
    stroke: var(--mascot-ink);
    stroke-width: 7;
    stroke-linecap: round;
  }
  .asleep .lids {
    opacity: 1;
    animation: none;
  }
  @keyframes blink {
    0%, 100% { opacity: 0; }
    96% { opacity: 1; }
    98.4% { opacity: 0; }
  }
  .shades path,
  .cap path {
    fill: var(--mascot-ink);
  }
  .shades .glint {
    fill: none;
    stroke: var(--on-color-fg);
    stroke-width: 6;
    stroke-linecap: round;
    opacity: 0.7;
  }
  /* It is black, and so is the night behind it. */
  :global([data-theme='dark']) .cap path:not(.tassel) {
    stroke: var(--site-fg-muted);
    stroke-width: 6;
    stroke-linejoin: round;
  }
  .cap .tassel {
    fill: none;
    stroke: var(--ink-sun);
    stroke-width: 7;
  }
  .cap .tassel-end {
    fill: var(--ink-sun);
  }
  @media (prefers-reduced-motion: reduce) {
    .lids { animation: none; }
  }
</style>
