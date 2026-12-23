<script lang="ts">
  import { getCoordContext } from "../context/coordinate-context.js";
  import { clientToLocal } from "../gestures/client-to-local.js";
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
    /** What it is, for screen readers. */
    label?: string;
    /** Where it is now, in the widget's own words and units, such as "10%". Without it a screen reader gets the coordinates. */
    says?: string;
  };

  let {
    x = $bindable(),
    y = $bindable(),
    color = colors.orange,
    constrain,
    step = 0.1,
    label = "Movable point",
    says,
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

  // For someone who can press but can't hold and drag, a tap picks the point up
  // and the next tap on the chart puts it there.
  const TAP_PX = 5;
  let isHeld = $state(false);
  let isTap = false;
  let from: Vec2 = [0, 0];
  let hit: SVGElement;

  $effect(() => {
    if (!isHeld) return;
    const chart = hit.closest("svg")!;
    const page = chart.ownerDocument;
    const stop = new AbortController();
    const { signal } = stop;
    // For a tap, Safari sends no click unless something under the finger listens for one.
    chart.addEventListener("click", () => {}, { signal });
    // The tap that picked it up still has its own click to come.
    let isNext = false;
    page.addEventListener("pointerdown", () => (isNext = true), { signal, capture: true });
    page.addEventListener("keydown", (e) => e.key === "Escape" && (isHeld = false), { signal });
    page.addEventListener("click", (e) => {
      if (!isNext) return;
      isHeld = false;
      const on = e.target as Element;
      if (chart.contains(on) && !on.closest(".mafs-movable-point")) setPos(ctx.pxToUser(clientToLocal(hit, e.clientX, e.clientY)));
    }, { signal });
    return () => stop.abort();
  });

  // Where two touch areas overlap, the browser gives the press to the handle that
  // was drawn last. It belongs to the nearest one.
  const toNearest = (e: PointerEvent) => {
    const off = (el: Element) => {
      const box = el.getBoundingClientRect();
      return Math.hypot(e.clientX - box.x - box.width / 2, e.clientY - box.y - box.height / 2);
    };
    const all = [...hit.closest("svg")!.querySelectorAll<SVGElement>(".mafs-movable-point")];
    const nearest = all.reduce((a, b) => (off(b) < off(a) ? b : a), hit);
    if (nearest === hit) return;
    e.stopImmediatePropagation();
    // Cancelled, or a mouse would give this one the focus.
    e.preventDefault();
    if (e.pointerType === "mouse") nearest.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    nearest.dispatchEvent(new PointerEvent(e.type, e));
  };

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

<g class={["handle", { held: isHeld }]} style:--handle={color}>
  <ellipse class="halo" cx={x} cy={y} rx={rx(isHeld ? HIT_PX : HALO_PX)} ry={ry(isHeld ? HIT_PX : HALO_PX)} />
  <ellipse class="dot" cx={x} cy={y} rx={rx(DOT_PX)} ry={ry(DOT_PX)} />
  <!-- The hit area is its own shape: a 44px touch target on top of a 14px dot. -->
  <ellipse
    bind:this={hit}
    cx={x}
    cy={y}
    rx={rx(HIT_PX)}
    ry={ry(HIT_PX)}
    class="mafs-movable-point"
    role="slider"
    tabindex={0}
    aria-label={label}
    aria-valuenow={x}
    aria-valuetext={says ?? `x: ${spoken(x)}, y: ${spoken(y)}`}
    onpointerdowncapture={toNearest}
    onkeydown={handleKeydown}
    use:drag={{
      pxToUser: ctx.pxToUser,
      onDragStart: (p) => {
        grab = [x - p[0], y - p[1]];
        from = p;
        isTap = !isHeld;
        isHeld = false;
      },
      onDrag: (p) => {
        if (Math.hypot((p[0] - from[0]) / rx(1), (p[1] - from[1]) / ry(1)) > TAP_PX) isTap = false;
        setPos([p[0] + grab[0], p[1] + grab[1]]);
      },
      onDragEnd: () => (isHeld = isTap),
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
  .handle:focus-within > .halo,
  .held > .halo {
    fill-opacity: 0.42;
  }
</style>
