import { render } from "@testing-library/svelte";
import type { ComponentProps } from "svelte";
import { describe, expect, it } from "vitest";
import { makeCoordContext, normalizeViewBox } from "../context/coordinate-context.js";
import type { Vec2 } from "../vec.js";
import Harness from "./Vector.harness.svelte";

const mount = (props: ComponentProps<typeof Harness>) => {
  const { container } = render(Harness, { props });
  const line = container.querySelector("line")!;
  const head = container.querySelector("polygon")!;
  const n = (name: string) => Number(line.getAttribute(name));
  return {
    line,
    head,
    from: line && ([n("x1"), n("y1")] as Vec2),
    to: line && ([n("x2"), n("y2")] as Vec2),
    corners: head?.getAttribute("points")!.split(" ").map((p) => p.split(",").map(Number) as unknown as Vec2),
  };
};

describe("<Vector>", () => {
  it("runs from the tail towards the tip, and ends in a head whose point is the tip", () => {
    const { from, to, corners } = mount({ tail: [0, 0], tip: [3, 4] });
    expect(from).toEqual([0, 0]);
    expect(corners[0]).toEqual([3, 4]);
    expect(to[1] / to[0]).toBeCloseTo(4 / 3);
    expect(to[0]).toBeLessThan(3);
  });

  it.each([
    ["the same scale on both axes", { x: [-5, 5], y: [-5, 5] }, [3, 4]],
    ["very different scales", { x: [0, 1000], y: [0, 1] }, [400, 0.7]],
    ["an arrow shorter than its head", { x: [-5, 5], y: [-5, 5] }, [0.05, 0.02]],
  ] as const)("draws an even head on screen with %s", (_, viewBox, tip) => {
    const { corners } = mount({ tail: [0, 0], tip, viewBox, width: 400, height: 400, preserveAspectRatio: false });
    const { userToPx } = makeCoordContext(normalizeViewBox(viewBox), 400, 400);
    const [point, left, right] = corners.map(userToPx) as [Vec2, Vec2, Vec2];
    const tail = userToPx([0, 0]);
    const middle: Vec2 = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2];
    const gap = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    expect(gap(point, left)).toBeCloseTo(gap(point, right));
    // Tail, middle of the head's back edge and tip are on one line.
    expect(gap(tail, middle) + gap(middle, point)).toBeCloseTo(gap(tail, point));
    expect(gap(middle, point)).toBeCloseTo(Math.min(10, gap(tail, point)));
  });

  it("gives shaft and head the same color and opacity", () => {
    const { line, head } = mount({ tail: [0, 0], tip: [1, 1], color: "magenta", opacity: 0.4 });
    expect([line.getAttribute("stroke"), head.getAttribute("fill")]).toEqual(["magenta", "magenta"]);
    expect([line.getAttribute("stroke-opacity"), head.getAttribute("fill-opacity")]).toEqual(["0.4", "0.4"]);
  });

  it("keeps its weight when the chart is resized", () => {
    const { line } = mount({ tail: [0, 0], tip: [1, 1], weight: 3 });
    expect(line.getAttribute("stroke-width")).toBe("3");
    expect(line.getAttribute("vector-effect")).toBe("non-scaling-stroke");
  });

  it("draws nothing when it has no length", () => {
    const { line, head } = mount({ tail: [1, 1], tip: [1, 1] });
    expect([line, head]).toEqual([null, null]);
  });
});
