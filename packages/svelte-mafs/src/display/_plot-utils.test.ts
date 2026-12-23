import { describe, expect, it } from "vitest";
import type { Sample } from "../sampling.js";
import {
  buildPath,
  dashArrayFor,
} from "./_plot-utils.js";

describe("buildPath", () => {
  it("empty sample list → empty string", () => {
    expect(buildPath([])).toBe("");
  });

  it("draws nothing for a curve that never leaves its first point", () => {
    expect(buildPath([[1, 2]])).toBe("");
    expect(buildPath([[1, 2], [1, 2], [1, 2]])).toBe("");
  });

  it("three samples → M + 2 L", () => {
    const s: Sample[] = [
      [0, 0],
      [1, 1],
      [2, 4],
    ];
    expect(buildPath(s)).toBe("M 0 0 L 1 1 L 2 4");
  });

  it("NaN y breaks the stroke into sub-paths with a fresh M", () => {
    const s: Sample[] = [
      [0, 0],
      [1, 1],
      [1.5, Number.NaN],
      [2, 4],
      [3, 9],
    ];
    expect(buildPath(s)).toBe("M 0 0 L 1 1 M 2 4 L 3 9");
  });

  it("leading NaN is skipped; first finite point is the M", () => {
    const s: Sample[] = [
      [0, Number.NaN],
      [1, 1],
      [2, 4],
    ];
    expect(buildPath(s)).toBe("M 1 1 L 2 4");
  });

  it("infinite y is treated identically to NaN (stroke break)", () => {
    const s: Sample[] = [
      [0, 0],
      [1, Number.POSITIVE_INFINITY],
      [2, 2],
    ];
    expect(buildPath([[-1, 0], ...s, [3, 3]])).toBe("M -1 0 L 0 0 M 2 2 L 3 3");
    expect(buildPath(s)).toBe("");
  });
});

describe("dashArrayFor", () => {
  it('solid → null', () => {
    expect(dashArrayFor("solid")).toBeNull();
  });
  it("dashed → '6 6'", () => {
    expect(dashArrayFor("dashed")).toBe("6 6");
  });
  it("dotted → '2 4'", () => {
    expect(dashArrayFor("dotted")).toBe("2 4");
  });
});
