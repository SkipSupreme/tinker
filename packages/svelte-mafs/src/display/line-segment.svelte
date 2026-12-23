<script lang="ts">
  import { sameSpot, type Vec2 } from "../vec.js";

  interface Props {
    point1: Vec2;
    point2: Vec2;
    color?: string;
    opacity?: number;
    /** Stroke width in pixels, kept visually constant via vector-effect. */
    weight?: number;
    svg?: Record<string, string | number>;
  }

  const {
    point1,
    point2,
    color = "var(--mafs-fg, #333)",
    opacity = 1,
    weight = 2,
    svg,
  }: Props = $props();
</script>

<!-- With no length there is nothing to draw, and Safari would still draw round
     or square ends, as wide in user units as they should be in px. -->
{#if !sameSpot(point1, point2)}
  <line
    x1={point1[0]}
    y1={point1[1]}
    x2={point2[0]}
    y2={point2[1]}
    stroke={color}
    stroke-opacity={opacity}
    stroke-width={weight}
    vector-effect="non-scaling-stroke"
    {...svg}
  />
{/if}
