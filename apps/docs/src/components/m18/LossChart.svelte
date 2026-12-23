<script lang="ts">
  import { fromAction } from 'svelte/attachments';
  import { drag } from 'svelte-mafs';

  export interface Line {
    /** One loss per step. */
    values: ArrayLike<number>;
    color: string;
    /** Drawn thin and pale, to compare against. */
    faint?: boolean;
    /** Every step as it was, with nothing smoothed. */
    plain?: boolean;
    dashed?: boolean;
  }
  interface Props {
    lines: Line[];
    /** How many steps wide the picture is. */
    steps: number;
    /** Changes whenever the values do. There are too many of them to watch. */
    version?: number;
    /** Losses measured on held-out text. */
    dots?: { step: number; loss: number }[];
    chosen?: number;
    /** Called with the number of a dot when someone pulls the chosen one along, or taps the chart. Without this the chart is a picture. */
    onpick?: (dot: number) => void;
    /** Losses worth knowing, drawn as dashed lines. */
    marks?: { loss: number; name: string; /** For a phone. */ short?: string }[];
    low?: number;
    high?: number;
    height?: number;
    label: string;
  }
  let { lines, steps, version = 0, dots = [], chosen = -1, onpick, marks = [], low: usualLow = 1.4, high = 4.4, height = 260, label }: Props = $props();

  /** A long run can get below where the chart usually ends. */
  const low = $derived.by(() => {
    void version;
    let lowest = usualLow;
    for (const { values } of lines) for (let i = 0; i < values.length; i++) if (values[i] < lowest) lowest = values[i];
    return lowest;
  });

  let width = $state(640);
  const pad = { left: 26, right: 10, top: 20, bottom: 24 };
  const x = $derived((step: number) => pad.left + (step / steps) * (width - pad.left - pad.right));
  const y = $derived((loss: number) => pad.top + ((high - Math.min(loss, high)) / (high - low)) * (height - pad.top - pad.bottom));

  /** Each point becomes the average of its neighbors, so the trend shows through the noise. */
  function smooth(values: ArrayLike<number>, reach: number): number[] {
    const sums = [0];
    for (let i = 0; i < values.length; i++) sums.push(sums[i] + values[i]);
    return Array.from(values, (_, i) => {
      const r = Math.min(i, values.length - 1 - i, reach);
      return (sums[i + r + 1] - sums[i - r]) / (2 * r + 1);
    });
  }
  const path = (values: ArrayLike<number>) =>
    Array.from({ length: Math.min(values.length, steps + 1) }, (_, i) => (Number.isFinite(values[i]) ? `${x(i).toFixed(1)},${y(values[i]).toFixed(1)}` : '')).filter(Boolean).join(' ');

  const drawn = $derived.by(() => {
    void version;
    return lines.map(({ values, plain, ...line }) => ({ ...line, raw: line.faint || plain ? '' : path(values), trend: path(plain ? values : smooth(values, Math.round(steps / 100))) }));
  });

  const narrow = $derived(width < 420);
  const xTicks = $derived(narrow ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]);
  const apart = $derived(high - low > 7 ? (high - low > 14 ? 5 : 2) : 1);
  const yTicks = $derived(Array.from({ length: Math.floor(high / apart) - Math.ceil(low / apart) + 1 }, (_, i) => (Math.ceil(low / apart) + i) * apart));
  // The curve runs from the top left to the bottom right. High lines have room
  // for a name on the right, low ones on the left underneath.
  const isHigh = (loss: number) => loss > low + (high - low) / 3;

  function pick(px: number): void {
    const far = dots.map(({ step }) => Math.abs(x(step) - px));
    onpick?.(far.indexOf(Math.min(...far)));
  }
  /** A finger that goes sideways this many pixels wants the chart. One that goes up or down wants the page. */
  const SIDEWAYS = 6;
  let from = 0;
  let isPulling = false;
  const pull = fromAction(drag, () => ({
    pxToUser: (px) => px,
    onDragStart: ([px]) => (from = px),
    onDrag: ([px]) => {
      isPulling ||= Math.abs(px - from) > SIDEWAYS;
      if (isPulling) pick(px);
    },
    onDragEnd: () => (isPulling = false),
  }));
  const tap = (event: MouseEvent & { currentTarget: SVGElement }) => pick(event.clientX - event.currentTarget.getBoundingClientRect().left);
</script>

<div class="chart" bind:clientWidth={width}>
  <!-- Whoever sets onpick has a slider that does the same for a keyboard. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <svg viewBox="0 0 {width} {height}" {width} {height} role="img" aria-label={label} class={{ pulls: onpick }} onclick={onpick && tap} {@attach onpick && dots.length > 1 && pull}>
    <text class="name" x="0" y="10">loss</text>
    {#each yTicks as loss (loss)}
      <text class="tick" x={pad.left - 9} y={y(loss) + 4} text-anchor="end">{loss}</text>
    {/each}
    {#each xTicks as part (part)}
      <text class="tick" x={x(part * steps)} y={height - 6} text-anchor={part === 0 ? 'start' : part === 1 ? 'end' : 'middle'}>
        {Math.round(part * steps).toLocaleString('en-US')}{#if part === 1}<tspan class="name" dx="4">steps</tspan>{/if}
      </text>
    {/each}
    <path class="axis" d="M{pad.left} {pad.top}V{height - pad.bottom}H{width - pad.right}" />

    {#each marks as { loss, name, short } (name)}
      <line class="mark" x1={pad.left} x2={width - pad.right} y1={y(loss)} y2={y(loss)} />
      <text class="name" x={isHigh(loss) ? width - pad.right : pad.left + 6} y={y(loss) + (isHigh(loss) ? -5 : 14)} text-anchor={isHigh(loss) ? 'end' : 'start'}>{narrow && short ? short : name}</text>
    {/each}

    {#each drawn as { color, faint, dashed, raw, trend }, i (i)}
      {#if raw}<polyline class="raw" points={raw} stroke={color} />{/if}
      <polyline class="trend" class:faint class:dashed points={trend} stroke={color} />
    {/each}

    {#each dots as { step, loss }, i (step)}
      {#if i === chosen && onpick}<circle class="halo" cx={x(step)} cy={y(loss)} r="13" />{/if}
      <circle class={['dot', { chosen: i === chosen, handle: i === chosen && onpick }]} cx={x(step)} cy={y(loss)} r={i === chosen ? 6.5 : 4.5} />
    {/each}
  </svg>
</div>

<style>
  .chart { min-width: 0; }
  svg { display: block; overflow: visible; }
  .pulls { cursor: ew-resize; touch-action: pan-y; user-select: none; -webkit-user-select: none; }
  .tick { font-family: KaTeX_Main, var(--font-body); font-size: 14px; fill: var(--site-fg-muted); }
  .name { font-family: var(--font-body); font-size: 12px; fill: var(--site-fg-muted); }
  .axis { fill: none; stroke: var(--mafs-line-color, var(--site-fg-muted)); stroke-width: 1; opacity: 0.6; }
  .mark { stroke: var(--site-fg-muted); stroke-width: 1; stroke-dasharray: 3 5; opacity: 0.55; }
  polyline { fill: none; stroke-linejoin: round; stroke-linecap: round; }
  .raw { stroke-width: 1; opacity: 0.35; }
  .trend { stroke-width: 2.5; }
  .faint { stroke-width: 1.75; opacity: 0.55; }
  .dashed { stroke-dasharray: 5 7; }
  .dot { fill: var(--ink-teal); stroke: var(--demo-card); stroke-width: 2; }
  .dot.chosen { stroke: var(--site-fg); }
  .dot.handle { fill: var(--ink-orange); stroke: var(--demo-card); }
  .halo { fill: var(--ink-orange); opacity: 0.25; }
</style>
