import { describe, it, expect } from "vitest";
import { makeCoordContext, normalizeViewBox } from "../context/coordinate-context.js";
import { clientToLocal } from "./client-to-local.js";

type Matrix2D = { a: number; b: number; c: number; d: number; e: number; f: number };

/**
 * jsdom has no layout, so it reports every rect as zero-sized and every
 * transform as missing. That is how the scaled-svg drag bug passed the whole
 * unit suite. These stubs supply what a browser would report.
 */
function fakeSvg(opts: {
  attr: [number, number];
  viewBox: [number, number, number, number];
  ctm: Matrix2D | null;
  rect?: { left: number; top: number };
}) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  svg.appendChild(circle);
  const [x, y, width, height] = opts.viewBox;
  Object.defineProperty(svg, "viewBox", { value: { baseVal: { x, y, width, height } } });
  Object.defineProperty(svg, "width", { value: { baseVal: { value: opts.attr[0] } } });
  Object.defineProperty(svg, "height", { value: { baseVal: { value: opts.attr[1] } } });
  Object.defineProperty(svg, "getScreenCTM", { value: () => opts.ctm });
  Object.defineProperty(svg, "getBoundingClientRect", {
    value: () => ({ left: opts.rect?.left ?? 0, top: opts.rect?.top ?? 0 }),
  });
  return { svg, circle };
}

const unitSquare = normalizeViewBox({ x: [-5, 5], y: [-5, 5] });

describe("clientToLocal", () => {
  it("tracks the pointer when CSS renders the svg at twice its attribute size", () => {
    const { circle } = fakeSvg({
      attr: [400, 400],
      viewBox: [-5, -5, 10, 10],
      ctm: { a: 80, b: 0, c: 0, d: 80, e: 400, f: 400 },
    });
    const { pxToUser } = makeCoordContext(unitSquare, 400, 400);
    const [x, y] = pxToUser(clientToLocal(circle, 480, 320));
    expect(x).toBeCloseTo(1, 9);
    expect(y).toBeCloseTo(1, 9);
  });

  it("ignores the letterbox bars when the aspect ratios differ", () => {
    const { circle } = fakeSvg({
      attr: [600, 300],
      viewBox: [-5, -5, 10, 10],
      ctm: { a: 30, b: 0, c: 0, d: 30, e: 300, f: 150 },
    });
    const { pxToUser } = makeCoordContext(unitSquare, 600, 300);
    const [x, y] = pxToUser(clientToLocal(circle, 360, 150));
    expect(x).toBeCloseTo(2, 9);
    expect(y).toBeCloseTo(0, 9);
  });

  it("accounts for the svg's position on the page", () => {
    const { circle } = fakeSvg({
      attr: [400, 400],
      viewBox: [-5, -5, 10, 10],
      ctm: { a: 40, b: 0, c: 0, d: 40, e: 200 + 137, f: 200 + 911 },
    });
    const { pxToUser } = makeCoordContext(unitSquare, 400, 400);
    const [x, y] = pxToUser(clientToLocal(circle, 337, 1111));
    expect(x).toBeCloseTo(0, 9);
    expect(y).toBeCloseTo(0, 9);
  });

  it("falls back to the bounding rect when there is no transform to invert", () => {
    const { circle } = fakeSvg({
      attr: [400, 400],
      viewBox: [-5, -5, 10, 10],
      ctm: null,
      rect: { left: 10, top: 20 },
    });
    expect(clientToLocal(circle, 110, 220)).toEqual([100, 200]);
  });

  it("falls back to the bounding rect when the svg is collapsed to zero size", () => {
    const { circle } = fakeSvg({
      attr: [400, 400],
      viewBox: [-5, -5, 10, 10],
      ctm: { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0 },
    });
    const [x, y] = clientToLocal(circle, 5, 5);
    expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
  });

  it("uses the node's own rect for plain HTML elements", () => {
    const div = document.createElement("div");
    expect(clientToLocal(div, 42, 24)).toEqual([42, 24]);
  });
});
