<script lang="ts">
  import {
    makeCoordContext,
    normalizeViewBox,
    setCoordContext,
    type CoordContext,
  } from "../context/coordinate-context.js";
  import { setLabelLayer, type ChartLabel } from "../context/label-layer.js";
  import type { MafsProps } from "./mafs-props.js";
  import { SvelteSet } from "svelte/reactivity";

  const {
    width,
    height,
    viewBox: propViewBox,
    preserveAspectRatio = true,
    // pan / zoom are accepted but inert in this stream. Gesture actions land
    // in Stream 3; the integration that mutates `vb` lands in Stream 6.
    pan: _pan = false,
    zoom: _zoom = false,
    label,
    children,
  }: MafsProps = $props();

  // ResizeObserver-driven "auto" sizing lands post-Phase-2. For now, fall back
  // to a concrete pixel value so `userToPx` is still well-defined.
  const AUTO_PX_FALLBACK = 500;

  let widthPx = $derived(typeof width === "number" ? width : AUTO_PX_FALLBACK);
  let heightPx = $derived(typeof height === "number" ? height : AUTO_PX_FALLBACK);

  // Prop-reactive for now. When Stream 6 wires pan/zoom gestures, this will
  // refactor to `$state` so gesture handlers can mutate it directly.
  let vb = $derived(normalizeViewBox(propViewBox));

  /** The svg's size in pixels, and where it lies in the view as parts of the view's size. */
  type Box = { width: number; height: number; left: number; top: number; across: number; down: number };
  let view: HTMLDivElement | undefined = $state();
  let svg: SVGSVGElement | undefined = $state();
  let measured = $state<Box | null>(null);

  $effect(() => {
    if (!svg || !view || typeof ResizeObserver === "undefined") return;
    const [svgEl, viewEl] = [svg, view];
    const measure = () => {
      const box = svgEl.getBoundingClientRect();
      const origin = viewEl.getBoundingClientRect();
      if (box.width === 0 || box.height === 0 || origin.width === 0 || origin.height === 0) return;
      measured = {
        width: box.width,
        height: box.height,
        left: (box.left - origin.left) / origin.width,
        top: (box.top - origin.top) / origin.height,
        across: box.width / origin.width,
        down: box.height / origin.height,
      };
    };
    const observer = new ResizeObserver(measure);
    observer.observe(svgEl);
    observer.observe(viewEl);
    return () => observer.disconnect();
  });

  // A set, because a component that is being destroyed reads $state as it was
  // before the update. Filtering an array there threw away any labels that the
  // same update had just added.
  const labels = new SvelteSet<ChartLabel>();
  setLabelLayer({
    add: (label) => {
      labels.add(label);
      return () => labels.delete(label);
    },
  });

  let reactive = $derived(
    makeCoordContext(vb, widthPx, heightPx, {
      width: measured?.width ?? widthPx,
      height: measured?.height ?? heightPx,
      uniform: preserveAspectRatio,
    }),
  );

  // Getter-based context: children see the latest transforms if vb later
  // mutates (without needing to re-publish context, which can only happen
  // during parent init).
  const ctx: CoordContext = {
    get userToPx() {
      return reactive.userToPx;
    },
    get pxToUser() {
      return reactive.pxToUser;
    },
    get viewBox() {
      return reactive.viewBox;
    },
    get widthPx() {
      return reactive.widthPx;
    },
    get heightPx() {
      return reactive.heightPx;
    },
    get unitsPerPx() {
      return reactive.unitsPerPx;
    },
    get renderScale() {
      return reactive.renderScale;
    },
  };
  setCoordContext(ctx);

  // The inner <g> flips y so children render with y-up math convention; that
  // means the SVG viewBox must span [-yMax, -yMin] on its y-axis, not
  // [yMin, yMax].
  const svgViewBox = $derived(
    `${vb.xMin} ${-vb.yMax} ${vb.xMax - vb.xMin} ${vb.yMax - vb.yMin}`,
  );
  const preserve = $derived(preserveAspectRatio ? "xMidYMid meet" : "none");

  // Percentages of the svg's box, so labels hold their place at any size,
  // including in server HTML before anything has been measured.
  const place = (x: number, y: number): string => {
    const w = measured?.width ?? widthPx;
    const h = measured?.height ?? heightPx;
    const [ux, uy] = reactive.unitsPerPx;
    const left = w / 2 + (x - (vb.xMin + vb.xMax) / 2) / ux;
    const top = h / 2 - (y - (vb.yMin + vb.yMax) / 2) / uy;
    return `left: ${(100 * left) / w}%; top: ${(100 * top) / h}%`;
  };
  // Paper is narrower than the screen and nothing gets measured there, so this is in percent as well.
  const layerBox = $derived(
    measured
      ? `left: ${100 * measured.left}%; top: ${100 * measured.top}%; width: ${100 * measured.across}%; height: ${100 * measured.down}%`
      : "inset: 0",
  );
</script>

<div class="mafs-view" bind:this={view}>
  <svg
    bind:this={svg}
    viewBox={svgViewBox}
    width={widthPx}
    height={heightPx}
    preserveAspectRatio={preserve}
    role="group"
    aria-label={label}
    style="aspect-ratio: {widthPx} / {heightPx}; overflow: visible;"
    data-mafs-root
  >
    <g transform="scale(1, -1)">
      {@render children?.()}
    </g>
  </svg>
  {#if labels.size > 0}
    <div class="mafs-labels" style={layerBox} aria-hidden="true">
      {#each labels as l (l)}
        <span class="mafs-label" style="{place(l.x, l.y)}; font-size: {l.sizePx}px; color: {l.color}">
          {@html l.html}
        </span>
      {/each}
    </div>
  {/if}
</div>

<style>
  .mafs-view {
    position: relative;
    width: 100%;
    min-width: 0;
  }
  .mafs-view > svg {
    display: block;
  }
  .mafs-labels {
    position: absolute;
    pointer-events: none;
  }
  .mafs-label {
    position: absolute;
    transform: translate(-50%, -50%);
    line-height: 1;
    white-space: nowrap;
    user-select: none;
    -webkit-user-select: none;
  }
</style>
