import { getContext, setContext } from "svelte";

/** A math label pinned to a point in the chart. Fields are read live. */
export interface ChartLabel {
  readonly x: number;
  readonly y: number;
  readonly html: string;
  readonly sizePx: number;
  readonly color: string;
}

export interface LabelLayer {
  /** Returns the function that removes the label. */
  readonly add: (label: ChartLabel) => () => void;
}

const KEY = Symbol("mafs.labels");

export const setLabelLayer = (layer: LabelLayer): LabelLayer => setContext(KEY, layer);

export const getLabelLayer = (): LabelLayer => {
  const layer = getContext<LabelLayer | undefined>(KEY);
  if (!layer) throw new Error("<Mafs> context missing. Wrap your component in <Mafs>.");
  return layer;
};
