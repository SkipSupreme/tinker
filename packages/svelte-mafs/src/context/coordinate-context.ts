import { getContext, setContext } from "svelte";
import type { Vec2 } from "../vec.js";

export interface UserViewBox {
  readonly x: readonly [number, number];
  readonly y: readonly [number, number];
}

export interface NormalizedViewBox {
  readonly xMin: number;
  readonly xMax: number;
  readonly yMin: number;
  readonly yMax: number;
}

export interface CoordContext {
  readonly userToPx: (user: Vec2) => Vec2;
  readonly pxToUser: (px: Vec2) => Vec2;
  readonly viewBox: NormalizedViewBox;
  readonly widthPx: number;
  readonly heightPx: number;
  /**
   * User units per on-screen px on each axis, for the size the chart renders
   * at now. Inside `scale(ux, -uy)` one unit is one screen px, which is how
   * labels, dots and arrowheads keep their size when CSS resizes the chart.
   */
  readonly unitsPerPx: Vec2;
  /** Rendered size over declared size. Below 1 on a phone. */
  readonly renderScale: number;
}

export interface RenderedSize {
  readonly width: number;
  readonly height: number;
  /** True when one unit is the same length on both axes. */
  readonly uniform: boolean;
}

/**
 * On-screen size for something declared at `px`: shrinks with the chart but
 * stops at `min`, and never grows past what was declared.
 */
export const legiblePx = (px: number, renderScale: number, min: number): number =>
  Math.min(px, Math.max(px * renderScale, Math.min(px, min)));

export const normalizeViewBox = (vb: UserViewBox): NormalizedViewBox => {
  const [x0, x1] = vb.x;
  const [y0, y1] = vb.y;
  return {
    xMin: Math.min(x0, x1),
    xMax: Math.max(x0, x1),
    yMin: Math.min(y0, y1),
    yMax: Math.max(y0, y1),
  };
};

export const makeCoordContext = (
  viewBox: NormalizedViewBox,
  widthPx: number,
  heightPx: number,
  rendered: RenderedSize = { width: widthPx, height: heightPx, uniform: true },
): CoordContext => {
  const { xMin, xMax, yMin, yMax } = viewBox;
  const xSpan = xMax - xMin;
  const ySpan = yMax - yMin;

  const userToPx = (user: Vec2): Vec2 => {
    const px = xSpan === 0 ? 0 : ((user[0] - xMin) / xSpan) * widthPx;
    const py = ySpan === 0 ? 0 : ((yMax - user[1]) / ySpan) * heightPx;
    return [px, py];
  };

  const pxToUser = (px: Vec2): Vec2 => {
    const ux = widthPx === 0 ? xMin : xMin + (px[0] / widthPx) * xSpan;
    const uy = heightPx === 0 ? yMax : yMax - (px[1] / heightPx) * ySpan;
    return [ux, uy];
  };

  const perUnit = (px: number, span: number) => (span > 0 && px > 0 ? px / span : 1);
  const sx = perUnit(rendered.width, xSpan);
  const sy = perUnit(rendered.height, ySpan);
  const tight = Math.min(sx, sy);
  const unitsPerPx: Vec2 = rendered.uniform ? [1 / tight, 1 / tight] : [1 / sx, 1 / sy];
  const renderScale = widthPx > 0 && rendered.width > 0 ? rendered.width / widthPx : 1;

  return { userToPx, pxToUser, viewBox, widthPx, heightPx, unitsPerPx, renderScale };
};

const KEY = Symbol("mafs.coord");

export const setCoordContext = (ctx: CoordContext): CoordContext =>
  setContext(KEY, ctx);

export const getCoordContext = (): CoordContext => {
  const ctx = getContext<CoordContext | undefined>(KEY);
  if (!ctx) {
    throw new Error("<Mafs> context missing. Wrap your component in <Mafs>.");
  }
  return ctx;
};
