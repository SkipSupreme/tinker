<script lang="ts">
  /**
   * The otter, plus everything it can put on. The overlay is drawn in the
   * artwork's own pixels (552 by 956), so it lines up at any size.
   * scripts/brand/build-otter.py makes the images.
   */
  import small from '../../assets/otter/otter-276.avif?url';
  import middle from '../../assets/otter/otter-414.avif?url';
  import large from '../../assets/otter/otter-552.avif?url';
  import fallback from '../../assets/otter/otter-552.webp?url';

  interface Props {
    /** Rendered height, any CSS length. */
    height: string;
    /** How wide it is on the page, where the height alone doesn't say. */
    sizes?: string;
    asleep?: boolean;
    shades?: boolean;
    cap?: boolean;
    alt?: string;
    eager?: boolean;
  }
  const { height, sizes = `calc(${height} * 0.58)`, asleep = false, shades = false, cap = false, alt = '', eager = false }: Props = $props();
</script>

<span class="otter" class:asleep style:height>
  <picture>
    <source type="image/avif" srcset="{small} 276w, {middle} 414w, {large} 552w" {sizes} />
    <img src={fallback} width="552" height="956" {alt} draggable="false" loading={eager ? 'eager' : 'lazy'} decoding="async" />
  </picture>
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
  /* Twice, and then it looks at you until you do something. */
  .lids {
    opacity: 0;
    animation: blink 2.4s step-end 2;
  }
  .otter:hover .lids { animation-name: blink-again; }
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
    80% { opacity: 1; }
    85.6% { opacity: 0; }
  }
  @keyframes blink-again {
    0%, 100% { opacity: 0; }
    20% { opacity: 1; }
    25.6% { opacity: 0; }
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
    .lids, .otter:hover .lids { animation: none; }
  }
</style>
