<script lang="ts">
  import { getCoordContext, legiblePx } from "../context/coordinate-context.js";
  import type { Vec2 } from "../vec.js";

  interface Props {
    tail: Vec2;
    tip: Vec2;
    color?: string;
    opacity?: number;
    weight?: number;
    /** Extra attributes for the shaft. */
    svg?: Record<string, string | number>;
  }

  const {
    tail,
    tip,
    color = "var(--mafs-fg, #333)",
    opacity = 1,
    weight = 2,
    svg,
  }: Props = $props();

  const ctx = getCoordContext();

  const HEAD_PX = 10;
  const MIN_HEAD_PX = 8;

  // Shaped in screen px, so it stays an arrowhead when x and y are scaled
  // differently. An svg marker would be sheared.
  const arrow = $derived.by(() => {
    const [ux, uy] = ctx.unitsPerPx;
    const dx = (tip[0] - tail[0]) / ux;
    const dy = (tip[1] - tail[1]) / uy;
    const length = Math.hypot(dx, dy);
    if (length === 0) return null;
    const size = Math.min(legiblePx(HEAD_PX, ctx.renderScale, MIN_HEAD_PX), length);
    /** So many px back from the tip, and so many to the side of the shaft. */
    const at = (back: number, side: number): Vec2 => [
      tip[0] - ((back * dx + side * dy) / length) * ux,
      tip[1] - ((back * dy - side * dx) / length) * uy,
    ];
    return { shaftEnd: at(size - 0.5, 0), head: [tip, at(size, size / 2), at(size, -size / 2)] };
  });
</script>

{#if arrow}
  <line
    x1={tail[0]}
    y1={tail[1]}
    x2={arrow.shaftEnd[0]}
    y2={arrow.shaftEnd[1]}
    stroke={color}
    stroke-opacity={opacity}
    stroke-width={weight}
    vector-effect="non-scaling-stroke"
    {...svg}
  />
  <polygon points={arrow.head.map((p) => p.join(",")).join(" ")} fill={color} fill-opacity={opacity} />
{/if}
