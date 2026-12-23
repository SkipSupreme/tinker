<script lang="ts">
  import { getCoordContext } from "../context/coordinate-context.js";
  import { drag } from "../gestures/drag.js";
  import { colors } from "../theme.js";
  import type { Vec2 } from "../vec.js";
  import type { Constraint } from "./constraints.js";

  type Props = {
    x: number;
    y: number;
    color?: string;
    /** Optional constraint piped through both drag and keyboard updates. */
    constrain?: Constraint;
    /** User-unit step for arrow keys. Shift multiplies by 10. */
    step?: number;
    /** Accessible label for screen readers. */
    label?: string;
  };

  let {
    x = $bindable(),
    y = $bindable(),
    color = colors.pink,
    constrain,
    step = 0.1,
    label = "Movable point",
  }: Props = $props();

  const ctx = getCoordContext();

  // Every handle in every chart is this size on screen, whatever the chart's
  // scale, so a learner can spot what is draggable at a glance.
  const DOT_PX = 7;
  const HALO_PX = 14;
  const HIT_PX = 22;
  const rx = (px: number) => px * ctx.unitsPerPx[0];
  const ry = (px: number) => px * ctx.unitsPerPx[1];

  // Single funnel for every x/y update so constrain() runs consistently
  // whether the source is a drag, a keystroke, or anything added later.
  const setPos = (p: Vec2) => {
    const [nx, ny] = constrain ? constrain(p) : p;
    x = nx;
    y = ny;
  };

  // Where on the point the pointer grabbed it. The hit area reaches well past
  // the dot, so without this the dot jumps to the pointer on the first move.
  let grab: Vec2 = [0, 0];

  const spoken = (v: number) => String(Math.round(v * 100) / 100);

  const handleKeydown = (e: KeyboardEvent) => {
    const mul = e.shiftKey ? 10 : 1;
    let dx = 0;
    let dy = 0;
    switch (e.key) {
      case "ArrowLeft":
        dx = -step * mul;
        break;
      case "ArrowRight":
        dx = step * mul;
        break;
      // ArrowUp increments y because Mafs is math-y-up (the root <g
      // scale(1,-1)> flipped screen-y), so visually "up" is +y.
      case "ArrowUp":
        dy = step * mul;
        break;
      case "ArrowDown":
        dy = -step * mul;
        break;
      default:
        return;
    }
    e.preventDefault();
    setPos([x + dx, y + dy]);
  };
</script>

<g class="handle" style:--handle={color}>
  <ellipse class="halo" cx={x} cy={y} rx={rx(HALO_PX)} ry={ry(HALO_PX)} />
  <ellipse class="dot" cx={x} cy={y} rx={rx(DOT_PX)} ry={ry(DOT_PX)} />
  <!--
    The hit area is its own shape: a 44px touch target on top of a 14px dot.
    aria-valuenow-x and aria-valuenow-y are not ARIA. Tests read them, and
    aria-valuetext is what a screen reader announces.
  -->
  <!-- svelte-ignore a11y_unknown_aria_attribute -->
  <ellipse
    cx={x}
    cy={y}
    rx={rx(HIT_PX)}
    ry={ry(HIT_PX)}
    class="mafs-movable-point"
    role="slider"
    tabindex={0}
    aria-label={label}
    aria-valuenow={x}
    aria-valuenow-x={x}
    aria-valuenow-y={y}
    aria-valuetext={`x: ${spoken(x)}, y: ${spoken(y)}`}
    onkeydown={handleKeydown}
    use:drag={{
      pxToUser: ctx.pxToUser,
      onDragStart: (p) => (grab = [x - p[0], y - p[1]]),
      onDrag: (p) => setPos([p[0] + grab[0], p[1] + grab[1]]),
    }}
  />
</g>

<style>
  .mafs-movable-point {
    fill: transparent;
    cursor: grab;
    outline: none;
    /* A finger on the point drags the point; anywhere else scrolls the page.
       Chrome ignores touch-action on inline boxes, and svg shapes are inline. */
    touch-action: none;
    display: block;
  }
  .mafs-movable-point:active {
    cursor: grabbing;
  }
  /* An svg outline is drawn in chart units, so 2px becomes 2 units. A
     non-scaling stroke stays 2px at any zoom. */
  .mafs-movable-point:focus-visible {
    stroke: var(--mafs-focus, var(--mafs-blue));
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }

  .halo,
  .dot {
    pointer-events: none;
  }
  /* The dot keeps the color of the thing it moves. The halo can be one color
     for every chart, so "this can be dragged" always looks the same. */
  .halo {
    fill: var(--mafs-handle-halo, var(--handle));
    fill-opacity: 0.22;
    transition: fill-opacity 120ms ease;
  }
  .dot {
    fill: var(--handle);
    stroke: var(--mafs-handle-ring, #fff);
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }
  .handle:hover > .halo,
  .handle:focus-within > .halo {
    fill-opacity: 0.42;
  }
</style>
