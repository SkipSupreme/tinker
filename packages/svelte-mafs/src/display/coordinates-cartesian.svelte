<script lang="ts">
  import { getCoordContext, legiblePx } from "../context/coordinate-context.js";
  import { inferLabels } from "../math.js";

  export interface Props {
    xAxis?: boolean;
    yAxis?: boolean;
    grid?: boolean;
    subdivisions?: number;
  }

  let {
    xAxis = true,
    yAxis = true,
    grid = true,
    // `subdivisions` is reserved for future minor-tick support; accepted now
    // so callers can pass it without re-plumbing when Stream 6 wires it up.
    subdivisions: _subdivisions = 1,
  }: Props = $props();

  const ctx = getCoordContext();
  const vb = $derived(ctx.viewBox);

  const sx = $derived(ctx.unitsPerPx[0]);
  const sy = $derived(ctx.unitsPerPx[1]);
  // The same face and size as the formulas around the chart.
  const FONT = "KaTeX_Main, var(--mafs-font, serif)";
  const fontPx = $derived(legiblePx(14, ctx.renderScale, 11.5));
  // String(5e-7) is "5e-7".
  const written = (tick: number) =>
    tick.toLocaleString("en-US", { maximumSignificantDigits: 12 }).replace("-", "\u2212");

  const xTicks = $derived(inferLabels(vb.xMin, vb.xMax));
  const yTicks = $derived(inferLabels(vb.yMin, vb.yMax));

  // Label positions in screen px. A label belongs next to its axis, but the
  // axis can sit at the chart's edge or off it, where the text gets cut off.
  const GAP = 6;
  const X_LABEL_ROOM = 20;
  const widthPx = (tick: number) => 0.52 * fontPx * written(tick).length;
  const yLabelRoom = $derived(Math.max(30, GAP + Math.max(...yTicks.map(widthPx))));
  const axisX = $derived(Math.min(Math.max(0, vb.xMin), vb.xMax));
  const axisY = $derived(Math.min(Math.max(0, vb.yMin), vb.yMax));
  const yLabelsRight = $derived((axisX - vb.xMin) / sx < yLabelRoom);
  const xLabelsAbove = $derived((axisY - vb.yMin) / sy < X_LABEL_ROOM);

  const clearOf = (v: number, min: number, max: number, unitsPerPx: number, room: number) =>
    (v - min) / unitsPerPx >= room && (max - v) / unitsPerPx >= room;
  const xLabels = $derived(xTicks.filter((t) => t !== 0 && clearOf(t, vb.xMin, vb.xMax, sx, widthPx(t) / 2 + 3)));
  const yLabels = $derived(yTicks.filter((t) => t !== 0 && clearOf(t, vb.yMin, vb.yMax, sy, fontPx * 0.7)));
</script>

<g data-mafs-coordinates>
  {#if grid}
    <g
      data-mafs-grid
      stroke="var(--mafs-grid-color, #e5e5e5)"
      stroke-width="1"
      fill="none"
    >
      {#each xTicks as x (`gx-${x}`)}
        <line x1={x} y1={vb.yMin} x2={x} y2={vb.yMax} vector-effect="non-scaling-stroke" />
      {/each}
      {#each yTicks as y (`gy-${y}`)}
        <line x1={vb.xMin} y1={y} x2={vb.xMax} y2={y} vector-effect="non-scaling-stroke" />
      {/each}
    </g>
  {/if}

  {#if xAxis}
    <line
      data-mafs-axis="x"
      x1={vb.xMin}
      y1={0}
      x2={vb.xMax}
      y2={0}
      stroke="var(--mafs-fg, #333)"
      stroke-width="1"
      vector-effect="non-scaling-stroke"
    />
    <g data-mafs-labels="x">
      {#each xLabels as x (`lx-${x}`)}
        <g transform="translate({x}, {axisY}) scale({sx}, {-sy})">
          <text
            y={xLabelsAbove ? -GAP : fontPx + GAP - 2}
            text-anchor="middle"
            fill="var(--mafs-fg, #333)"
            font-size={fontPx}
            font-family={FONT}
            stroke="var(--mafs-halo, transparent)"
            stroke-width="3"
            stroke-linejoin="round"
            paint-order="stroke"
          >{written(x)}</text>
        </g>
      {/each}
    </g>
  {/if}

  {#if yAxis}
    <line
      data-mafs-axis="y"
      x1={0}
      y1={vb.yMin}
      x2={0}
      y2={vb.yMax}
      stroke="var(--mafs-fg, #333)"
      stroke-width="1"
      vector-effect="non-scaling-stroke"
    />
    <g data-mafs-labels="y">
      {#each yLabels as y (`ly-${y}`)}
        <g transform="translate({axisX}, {y}) scale({sx}, {-sy})">
          <text
            x={yLabelsRight ? GAP : -GAP}
            dy={fontPx * 0.35}
            text-anchor={yLabelsRight ? "start" : "end"}
            fill="var(--mafs-fg, #333)"
            font-size={fontPx}
            font-family={FONT}
            stroke="var(--mafs-halo, transparent)"
            stroke-width="3"
            stroke-linejoin="round"
            paint-order="stroke"
          >{written(y)}</text>
        </g>
      {/each}
    </g>
  {/if}
</g>
