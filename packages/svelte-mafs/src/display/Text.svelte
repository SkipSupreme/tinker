<script lang="ts">
  import "katex/dist/katex.min.css";
  import katex from "katex";
  import { onDestroy } from "svelte";
  import { getCoordContext, legiblePx } from "../context/coordinate-context.js";
  import { getLabelLayer } from "../context/label-layer.js";
  import { colors } from "../theme.js";

  type Props = {
    x: number;
    y: number;
    latex: string;
    /** Font size in on-screen px. */
    size?: number;
    color?: string;
  };

  const { x, y, latex, size = 14, color = colors.fg }: Props = $props();

  const MIN_SIZE_PX = 12;
  const ctx = getCoordContext();

  // throwOnError: false turns a bad formula into visible red markup instead of
  // crashing the mount.
  const html = $derived(katex.renderToString(latex, { throwOnError: false, output: "html" }));
  const sizePx = $derived(legiblePx(size, ctx.renderScale, MIN_SIZE_PX));

  // The label is HTML in a layer over the svg, drawn by <Mafs>. A
  // <foreignObject> would keep it inline, but Safari paints KaTeX's positioned
  // spans outside the chart (WebKit bug 23113), and the chart's own scale
  // turns a 1px fraction bar into a block a whole unit tall.
  onDestroy(
    getLabelLayer().add({
      get x() { return x; },
      get y() { return y; },
      get html() { return html; },
      get sizePx() { return sizePx; },
      get color() { return color; },
    }),
  );
</script>
