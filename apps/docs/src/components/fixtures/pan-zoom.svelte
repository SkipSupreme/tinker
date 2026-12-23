<script lang="ts">
  import { panZoom, type Vec2 } from "svelte-mafs";

  // Captures every onZoom call on window so the e2e spec can read them
  // back via page.evaluate() / CDPSession after dispatching touches.
  type ZoomCall = { factor: number; centerPx: Vec2 };
  type PanCall = { deltaUser: Vec2 };

  const zoomCalls: ZoomCall[] = [];
  const panCalls: PanCall[] = [];

  if (typeof window !== "undefined") {
    (window as unknown as { __zoomCalls: ZoomCall[] }).__zoomCalls = zoomCalls;
    (window as unknown as { __panCalls: PanCall[] }).__panCalls = panCalls;
  }

  // Hydration marker: tests wait for this before dispatching pointer
  // events so the panZoom action is guaranteed attached.
  $effect(() => {
    (window as unknown as { __fixtureHydrated: boolean }).__fixtureHydrated = true;
  });

  // pxToUser: identity; the spec works in page-pixel space, which is
  // what panZoom's onZoom already reports for centerPx.
  const pxToUser = (px: Vec2): Vec2 => px;

  const onPan = (deltaUser: Vec2) => {
    panCalls.push({ deltaUser });
  };

  const onZoom = (factor: number, centerPx: Vec2) => {
    zoomCalls.push({ factor, centerPx });
  };
</script>

<div
  use:panZoom={{ pxToUser, onPan, onZoom }}
  data-testid="pan-zoom-target"
  class="target"
>
  pan / zoom target
</div>

<style>
  .target {
    width: 400px;
    height: 400px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--site-surface);
    border: 2px dashed var(--site-fg-muted);
    color: var(--site-fg);
    font-size: 14px;
    touch-action: none; /* let pointer events fire without browser gestures */
    user-select: none;
  }
</style>
