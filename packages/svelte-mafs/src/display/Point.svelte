<script lang="ts">
  import { getCoordContext, legiblePx } from "../context/coordinate-context.js";

  interface Props {
    x: number;
    y: number;
    /** Fill color. */
    color?: string;
    /** Fill opacity, 0–1. */
    opacity?: number;
    /** Escape hatch for arbitrary SVG attributes on the underlying shape. */
    svg?: Record<string, string | number>;
  }

  const {
    x,
    y,
    color = "var(--mafs-fg, #333)",
    opacity = 1,
    svg,
  }: Props = $props();

  const ctx = getCoordContext();

  const RADIUS_PX = 6;
  const MIN_RADIUS_PX = 4.5;
  const radiusPx = $derived(legiblePx(RADIUS_PX, ctx.renderScale, MIN_RADIUS_PX));
  const rx = $derived(radiusPx * ctx.unitsPerPx[0]);
  const ry = $derived(radiusPx * ctx.unitsPerPx[1]);
</script>

<!-- When the axes scale differently, an ellipse in user units is what looks
     like a round dot on screen. -->
{#if rx === ry}
  <circle cx={x} cy={y} r={rx} fill={color} fill-opacity={opacity} {...svg} />
{:else}
  <ellipse cx={x} cy={y} {rx} {ry} fill={color} fill-opacity={opacity} {...svg} />
{/if}
