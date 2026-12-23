import { render } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import Tex from "./Tex.svelte";

describe("Tex", () => {
  it("renders math for eyes and for screen readers", () => {
    const { container } = render(Tex, { math: "a_n = a_1 \\cdot r^{n-1}" });
    expect(container.querySelector(".katex-html")).not.toBeNull();
    expect(container.querySelector("math annotation")?.textContent).toBe("a_n = a_1 \\cdot r^{n-1}");
  });

  it("follows the formula it is given", async () => {
    const { container, rerender } = render(Tex, { math: "x" });
    await rerender({ math: "y^2" });
    expect(container.querySelector("annotation")?.textContent).toBe("y^2");
  });

  it("shows a bad formula instead of crashing", () => {
    const { container } = render(Tex, { math: "\\frac{1" });
    expect(container.textContent).toContain("\\frac{1");
  });
});
