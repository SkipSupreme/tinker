import { render } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import TextProbe from "./Text.probe.svelte";
import SwapProbe from "./Text.swap.probe.svelte";

const mount = (props: { x: number; y: number; latex: string; color?: string; size?: number }) => {
  const { container, unmount } = render(TextProbe, { props });
  const label = container.querySelector<HTMLElement>(".mafs-label");
  if (!label) throw new Error("label did not render");
  return { container, label, unmount };
};

describe("<Text>", () => {
  it("pins the label to its user coordinate as a share of the chart", () => {
    const { label } = mount({ x: 1, y: 2, latex: "x^2" });
    expect(parseFloat(label.style.left)).toBeCloseTo(60, 6);
    expect(parseFloat(label.style.top)).toBeCloseTo(30, 6);
  });

  it("renders outside the svg, because Safari misplaces HTML inside it", () => {
    const { container, label } = mount({ x: 0, y: 0, latex: "\\frac{1}{2}" });
    expect(label.closest("svg")).toBeNull();
    expect(container.querySelector("foreignObject")).toBeNull();
    expect(label.querySelector(".katex")).toBeTruthy();
  });

  it("applies color and size", () => {
    const { label } = mount({ x: 0, y: 0, latex: "x", color: "#ff00ff", size: 18 });
    expect(label.style.color).toMatch(/#ff00ff|rgb\(\s*255\s*,\s*0\s*,\s*255\s*\)/);
    expect(label.style.fontSize).toBe("18px");
  });

  it("removes the label when it unmounts", () => {
    const { container, unmount } = mount({ x: 0, y: 0, latex: "x" });
    unmount();
    expect(container.querySelector(".mafs-label")).toBeNull();
  });

  it("keeps the new labels when one update replaces all of them", async () => {
    const { container, rerender } = render(SwapProbe, { props: { names: ["a", "b"] } });
    const shown = () => [...container.querySelectorAll(".mafs-label")].map((l) => l.textContent!.trim());
    expect(shown()).toEqual(["a", "b"]);
    await rerender({ names: ["c", "d", "e"] });
    expect(shown()).toEqual(["c", "d", "e"]);
  });

  it("gracefully degrades on invalid LaTeX (no throw)", () => {
    expect(() => mount({ x: 0, y: 0, latex: "\\unknownmacro" })).not.toThrow();
  });
});
