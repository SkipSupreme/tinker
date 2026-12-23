<script lang="ts">
  import { getCoordContext } from "../context/coordinate-context.js";
  import { sample } from "../sampling.js";
  import { pieces, trace, withinReach } from "./_plot-utils.js";

  export interface Props {
    /** The boundary curve. Region is {(x, y) : y > f(x)} or y < f(x). */
    y: (x: number) => number;
    /**
     * Which half-plane to fill. v1 ships the single-curve form only;
     * between-two-curves lands in a follow-up.
     */
    direction?: "above" | "below";
    domain?: readonly [number, number];
    color?: string;
    opacity?: number;
    minSamplingDepth?: number;
  }

  let {
    y,
    direction = "above",
    domain,
    color = "var(--mafs-blue, #3B82F6)",
    opacity = 0.25,
    minSamplingDepth = 4,
  }: Props = $props();

  const ctx = getCoordContext();
  const vb = $derived(ctx.viewBox);

  const effectiveDomain = $derived(
    domain ?? ([vb.xMin, vb.xMax] as readonly [number, number]),
  );

  const samples = $derived(
    sample((x) => [x, y(x)], {
      domain: effectiveDomain,
      view: vb,
      minDepth: minSamplingDepth,
    }),
  );

  const closeY = $derived(direction === "above" ? vb.yMax : vb.yMin);

  // One region for each unbroken stretch of the curve. Where it has no value
  // there is no region either.
  const d = $derived(
    pieces(samples.map(withinReach(vb)))
      .map((piece) => `${trace(piece)} L ${piece.at(-1)![0]} ${closeY} L ${piece[0]![0]} ${closeY} Z`)
      .join(" "),
  );
</script>

<path
  data-mafs-plot="inequality"
  data-mafs-direction={direction}
  {d}
  fill={color}
  fill-opacity={opacity}
  stroke="none"
/>
