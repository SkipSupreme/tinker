import { describe, expect, it } from "vitest";
import { sample as sampleCurve, type Sample } from "./sampling.js";

interface Plot {
  domain: readonly [number, number];
  /** How far a straight piece may be from the curve. The chart is 500 of these tall. */
  tolerance: number;
  maxDepth: number;
  minDepth?: number;
}
const viewOf = ({ domain, tolerance }: Plot) => ({
  xMin: Math.min(...domain) - 1,
  xMax: Math.max(...domain) + 1,
  yMin: -250 * tolerance,
  yMax: 250 * tolerance,
});
/** The graph of y = f(x) on a chart around zero. */
const sample = (f: (x: number) => number, plot: Plot): Sample[] => sampleCurve((x) => [x, f(x)], { ...plot, view: viewOf(plot) });

const lin = (x: number) => 2 * x + 1;

const someLine = (points: Sample[], does: (from: Sample, to: Sample) => boolean) =>
  points.some((to, i) => {
    const from = points[i - 1];
    return !!from && [...from, ...to].every(Number.isFinite) && does(from, to);
  });
/** Whether a line is drawn from one side of zero to far off on the other. */
const leaps = (points: Sample[], axis: 0 | 1, by = 100) => someLine(points, (from, to) => Math.abs(to[axis] - from[axis]) > by && to[axis] * from[axis] < 0);

describe("sample", () => {
  describe("linear functions", () => {
    it("emits endpoints at the domain bounds", () => {
      const pts = sample(lin, {
        domain: [0, 10],
        tolerance: 0.01,
        maxDepth: 10,
      });
      expect(pts[0]).toEqual([0, 1]);
      expect(pts.at(-1)).toEqual([10, 21]);
    });

    it("every sampled point lies on the line", () => {
      const pts = sample(lin, {
        domain: [0, 10],
        tolerance: 0.001,
        maxDepth: 10,
      });
      for (const [x, y] of pts) {
        expect(y).toBeCloseTo(lin(x));
      }
    });

    it("point count is bounded (minDepth gives predictable size)", () => {
      const pts = sample(lin, {
        domain: [0, 10],
        tolerance: 0.01,
        maxDepth: 10,
        minDepth: 2,
      });
      // minDepth=2 → 4 leaf segments → ~9 points
      expect(pts.length).toBeLessThan(20);
      expect(pts.length).toBeGreaterThan(3);
    });
  });

  describe("nonlinear functions", () => {
    it("emits > 3 points for sin over [0, 2π]", () => {
      const pts = sample((x) => Math.sin(x), {
        domain: [0, 2 * Math.PI],
        tolerance: 0.01,
        maxDepth: 12,
      });
      expect(pts.length).toBeGreaterThan(3);
    });

    it("samples stay inside the requested domain", () => {
      const pts = sample((x) => Math.sin(x), {
        domain: [-1, 1],
        tolerance: 0.01,
        maxDepth: 10,
      });
      for (const [x] of pts) {
        expect(x).toBeGreaterThanOrEqual(-1);
        expect(x).toBeLessThanOrEqual(1);
      }
    });

    it("samples are monotonically increasing in x", () => {
      const pts = sample((x) => x * x, {
        domain: [-5, 5],
        tolerance: 0.01,
        maxDepth: 12,
      });
      for (let i = 1; i < pts.length; i++) {
        expect(pts[i]![0]).toBeGreaterThan(pts[i - 1]![0]);
      }
    });

    it("denser sampling near steeper regions", () => {
      // x^3 bends more sharply near 0 and hard at the edges
      const pts = sample((x) => x ** 3, {
        domain: [-2, 2],
        tolerance: 0.001,
        maxDepth: 12,
      });
      expect(pts.length).toBeGreaterThan(5);
    });
  });

  describe("pathological / discontinuous functions", () => {
    it("tan(x) near π/2 produces a NaN gap marker", () => {
      const pts = sample((x) => Math.tan(x), {
        domain: [0, Math.PI],
        tolerance: 0.1,
        maxDepth: 8,
      });
      const hasNaN = pts.some(([, y]) => Number.isNaN(y));
      expect(hasNaN).toBe(true);
    });

    it("1/x over domain including 0 terminates (maxDepth)", () => {
      // no stack overflow, no infinite loop
      const start = Date.now();
      const pts = sample((x) => 1 / x, {
        domain: [-1, 1],
        tolerance: 0.001,
        maxDepth: 10,
      });
      expect(Date.now() - start).toBeLessThan(1000);
      expect(pts.length).toBeGreaterThan(0);
    });

    it("step function produces many samples near the step", () => {
      const step = (x: number) => (x < 0 ? 0 : 1);
      const pts = sample(step, {
        domain: [-1, 1],
        tolerance: 0.001,
        maxDepth: 12,
      });
      // should recurse deeply around 0 before maxDepth bails
      expect(pts.length).toBeGreaterThan(10);
    });

    it("function returning NaN emits a gap marker", () => {
      const f = (x: number) => (x > 0 && x < 0.5 ? NaN : x);
      const pts = sample(f, {
        domain: [-1, 1],
        tolerance: 0.01,
        maxDepth: 10,
      });
      expect(pts.some(([, y]) => Number.isNaN(y))).toBe(true);
    });

    it("follows 1/x up to its asymptote on both sides, and breaks there", () => {
      const pts = sample((x) => 1 / x, { domain: [-3, 3], tolerance: 8 / 500, maxDepth: 14 });
      const gap = pts.findIndex(([, y]) => Number.isNaN(y));
      expect(pts[gap - 1]![1]).toBeLessThan(-100);
      expect(pts[gap + 1]![1]).toBeGreaterThan(100);
    });

    it("starts log(x) where it starts, not at the first even split", () => {
      const pts = sample(Math.log, { domain: [-1, 3], tolerance: 6 / 500, maxDepth: 14 });
      const first = pts.find(([, y]) => Number.isFinite(y))!;
      expect(first[0]).toBeLessThan(0.001);
    });

    it("breaks at an asymptote that no sample lands on", () => {
      const pts = sample(Math.tan, { domain: [0.1, 3], tolerance: 8 / 500, maxDepth: 14 });
      expect(leaps(pts, 1)).toBe(false);
      expect(pts.some(([, y]) => Number.isNaN(y))).toBe(true);
    });

    // A line up the side of a step would say that the function takes every value in between.
    it.each([
      ["a step", (x: number) => (x < 0 ? -1 : 1)],
      ["one that belongs to the lower side", (x: number) => (x > 0 ? 1 : 0)],
      ["stairs", (x: number) => Math.floor(x / 0.3)],
      ["stairs on a slope", (x: number) => 2 * x + Math.floor(x / 0.3)],
      ["a sawtooth", (x: number) => 3 * (x / 0.3 - Math.floor(x / 0.3))],
      ["a sawtooth that falls", (x: number) => 3 * (Math.floor(x / 0.3) - x / 0.3)],
    ])("leaves a gap where %s jumps", (_, f) => {
      const pts = sample(f, { domain: [-1, 1], tolerance: 4 / 500, maxDepth: 14 });
      // Nothing else in these is as steep as this.
      expect(someLine(pts, (from, to) => Math.abs(to[1] - from[1]) > 0.5 && to[0] - from[0] < 0.001)).toBe(false);
      expect(pts.some(([, y]) => Number.isNaN(y))).toBe(true);
    });

    it.each([1e-3, 1e-4, 1e-5])("breaks at a pole however narrow it is: %f / x", (width) => {
      for (const at of [-0.61, 0.123, 0.5001]) {
        const pts = sample((x) => width / (x - at), { domain: [-1, 1], tolerance: 2 / 500, maxDepth: 14 });
        expect(someLine(pts, (from, to) => from[0] < at && at < to[0] && Math.abs(to[1] - from[1]) > 0.02)).toBe(false);
      }
    });

    it.each([
      ["a cliff", (x: number) => 9 * Math.tanh(5000 * x)],
      ["a corner", (x: number) => 200 * Math.abs(x)],
      ["a root", (x: number) => Math.sign(x) * Math.abs(x) ** 0.1],
      ["a wobble", (x: number) => Math.round(1000 * x) / 1000],
    ])("keeps %s in one piece", (_, f) => {
      const pts = sample(f, { domain: [-1, 1.1], tolerance: 4 / 500, maxDepth: 14 });
      expect(pts.every(([, y]) => Number.isFinite(y))).toBe(true);
    });

    it("respects maxDepth: sin(1/x) near 0 still terminates", () => {
      const start = Date.now();
      const pts = sample((x) => Math.sin(1 / x), {
        domain: [0.01, 1],
        tolerance: 0.0001,
        maxDepth: 14,
      });
      expect(Date.now() - start).toBeLessThan(2000);
      expect(pts.length).toBeGreaterThan(0);
    });
  });

  describe("charts of any size, anywhere", () => {
    const chart = (y: [number, number]) => ({ domain: [0, 1] as const, view: { xMin: 0, xMax: 1, yMin: y[0], yMax: y[1] } });
    const draws = (points: Sample[]) => points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y));

    it.each<[string, number, [number, number]]>([
      ["billions", 2e10, [1e10, 3e10]],
      ["a sliver a long way up", 1e16 + 2, [1e16, 1e16 + 4]],
      ["tiny numbers", 2e-12, [1e-12, 3e-12]],
    ])("draws a curve in %s", (_, value, y) => {
      expect(draws(sampleCurve((x) => [x, value], chart(y)))).toBe(true);
      const { domain, view } = chart(y);
      expect(draws(sampleCurve((t) => [value, t], { domain, view: { xMin: view.yMin, xMax: view.yMax, yMin: 0, yMax: 1 } }))).toBe(true);
    });

    it("measures a curve against the chart it is on, across as well as up", () => {
      const wide = { domain: [0, Math.PI] as const, view: { xMin: -1000, xMax: 1000, yMin: -1, yMax: 1 } };
      const flat = sampleCurve((t) => [Math.cos(t), 0], wide).length;
      const tall = sampleCurve((t) => [0, Math.cos(t)], wide).length;
      expect(tall).toBeGreaterThan(flat);
    });

    it("breaks at the edge too, when the curve starts on its asymptote", () => {
      const [first] = sample(Math.tan, { domain: [Math.PI / 2, 3], tolerance: 8 / 500, maxDepth: 14 });
      expect(first![1]).toBeNaN();
    });
  });

  describe("curves that are not graphs", () => {
    const view = { xMin: -4, xMax: 4, yMin: -4, yMax: 4 };
    it("goes all the way round a circle", () => {
      const points = sampleCurve((t) => [Math.cos(t), Math.sin(t)], { domain: [0, 2 * Math.PI], view });
      expect(points.length).toBeGreaterThan(32);
      for (const [x, y] of points) expect(Math.hypot(x, y)).toBeCloseTo(1, 10);
    });

    it("is content with three points for a straight line", () => {
      expect(sampleCurve((t) => [t, 2 * t], { domain: [0, 1], view, minDepth: 0 })).toEqual([[0, 0], [0.5, 1], [1, 2]]);
    });

    it("breaks at a pole that no sample lands on, up or across", () => {
      const up = sampleCurve((t) => [t, 1 / (t - 0.1)], { domain: [-2, 2], view });
      const across = sampleCurve((t) => [1 / (t - 0.1), t], { domain: [-2, 2], view });
      expect(leaps(up, 1)).toBe(false);
      expect(leaps(across, 0)).toBe(false);
    });
  });

  describe("needles", () => {
    it.each([0, 3])("finds a pole too thin for the first few samples, %i up", (up) => {
      const points = sample((x) => up + 0.0005 / (x - 0.2), { domain: [-2, 2], tolerance: 8 / 500, maxDepth: 14 });
      const heights = points.map(([, y]) => y - up).filter(Number.isFinite);
      expect(Math.max(...heights)).toBeGreaterThan(1);
      expect(Math.min(...heights)).toBeLessThan(-1);
      expect(leaps(points, 1, 8)).toBe(false);
    });

    // The first 17 points of these are all nearly the same, and so are the ones halfway between them.
    // And 19.86 and 20.28 are the ones where a whole piece was the same in one more place.
    it.each([
      ["sin(20x)", 20, 5],
      ["sin(19.86x)", 19.86, 5],
      ["sin(20.28x)", 20.28, 5],
      ["sin(x), from far away", 1, 200],
    ])("follows every wave of %s", (_, speed, end) => {
      const view = { xMin: -end, xMax: end, yMin: -1.5, yMax: 1.5 };
      const points = sampleCurve((x) => [x, Math.sin(speed * x)], { domain: [-end, end], view });
      let next = 1;
      let off = 0;
      for (let x = -end; x <= end; x += end / 2000) {
        while (points[next]![0] < x) next++;
        const [[x0, y0], [x1, y1]] = [points[next - 1]!, points[next]!];
        off = Math.max(off, Math.abs(y0 + ((x - x0) / (x1 - x0)) * (y1 - y0) - Math.sin(speed * x)));
      }
      // 2 px of a chart of 500.
      expect(off).toBeLessThan(2 * (3 / 500));
    });

    it("sees every branch of tan(x), from far away", () => {
      const points = sample(Math.tan, { domain: [-200, 200], tolerance: 4 / 500, maxDepth: 14 });
      const ups = points.filter(([, y], i) => i > 0 && points[i - 1]![1] < 0 && y >= 0);
      expect(ups.length).toBeGreaterThanOrEqual(Math.floor(400 / Math.PI));
    });

    it("does not chase rounding errors", () => {
      const points = sample((x) => 1e-12 * Math.sin(1e5 * x), { domain: [-2, 2], tolerance: 8 / 500, maxDepth: 14 });
      expect(points.length).toBeLessThan(40);
    });
  });

  describe("degenerate inputs", () => {
    it("zero-width domain returns a single point", () => {
      const pts = sample(lin, {
        domain: [3, 3],
        tolerance: 0.01,
        maxDepth: 10,
      });
      expect(pts).toHaveLength(1);
      expect(pts[0]).toEqual([3, lin(3)]);
    });

    it("reversed domain is handled (swapped)", () => {
      const pts = sample(lin, {
        domain: [10, 0],
        tolerance: 0.01,
        maxDepth: 10,
      });
      expect(pts.length).toBeGreaterThanOrEqual(3);
      // output should still be increasing in x
      for (let i = 1; i < pts.length; i++) {
        expect(pts[i]![0]).toBeGreaterThan(pts[i - 1]![0]);
      }
    });
  });
});
