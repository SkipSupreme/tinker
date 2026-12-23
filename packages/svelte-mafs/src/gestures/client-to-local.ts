import type { Vec2 } from "../vec.js";

const owningSvg = (node: Element): SVGSVGElement | null => {
  if (!("ownerSVGElement" in node)) return null;
  return (node as SVGElement).ownerSVGElement ?? (node as SVGSVGElement);
};

/**
 * Pointer position in the coordinate space `CoordContext.pxToUser` expects:
 * px of the svg's declared width and height, whatever size it renders at.
 *
 * CSS can stretch the svg and preserveAspectRatio can letterbox it, so
 * subtracting the bounding rect drifts from the cursor in both cases. The
 * screen transform already includes them, along with page zoom and ancestor
 * transforms, so invert that instead.
 */
export const clientToLocal = (node: Element, clientX: number, clientY: number): Vec2 => {
  const svg = owningSvg(node);
  const box = svg?.viewBox?.baseVal;
  const m = svg?.getScreenCTM?.();
  if (svg && m && box && box.width > 0 && box.height > 0) {
    const det = m.a * m.d - m.b * m.c;
    if (det !== 0) {
      const dx = clientX - m.e;
      const dy = clientY - m.f;
      const vx = (m.d * dx - m.c * dy) / det;
      const vy = (m.a * dy - m.b * dx) / det;
      return [
        ((vx - box.x) / box.width) * svg.width.baseVal.value,
        ((vy - box.y) / box.height) * svg.height.baseVal.value,
      ];
    }
  }
  const rect = (svg ?? node).getBoundingClientRect();
  return [clientX - rect.left, clientY - rect.top];
};
