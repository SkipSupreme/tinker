import { describe, expect, it } from 'vitest';
import { DIAMOND, forward, madeFrom, NEURON, PRODUCT, product, sendBack, SQUARE, SQUARE_PLUS, wiresOf, type Graph, type Numbers } from './graphs';

/** Send everything back, last box first, the way the lessons do. */
function walk({ boxes, inputs }: Graph): Numbers {
  const wires = wiresOf(boxes, forward(boxes, inputs));
  return boxes.toReversed().reduce((grad, box) => sendBack(box.name, wires, grad), { [boxes.at(-1)!.name]: 1 } as Numbers);
}

/** The slope for one input, without any rules: nudge it both ways. */
function nudge({ boxes, inputs }: Graph, name: string): number {
  const h = 1e-6;
  const at = (v: number) => forward(boxes, { ...inputs, [name]: v })[boxes.at(-1)!.name];
  return (at(inputs[name] + h) - at(inputs[name] - h)) / (2 * h);
}

describe('graphs', () => {
  it.each(Object.entries({ PRODUCT, SQUARE, SQUARE_PLUS, NEURON, DIAMOND }))('%s: the walk back agrees with a nudge', (_, graph) => {
    const grad = walk(graph);
    for (const name of Object.keys(graph.inputs)) expect(grad[name]).toBeCloseTo(nudge(graph, name), 6);
  });

  it('gives the numbers the lessons print', () => {
    expect(forward(PRODUCT.boxes, PRODUCT.inputs)).toMatchObject({ e: -1, f: -10 });
    expect(walk(PRODUCT)).toEqual({ f: 1, e: 10, c: -1, a: 10, b: 10 });
    expect(walk(SQUARE).a).toBe(6);
    expect(walk(DIAMOND)).toEqual({ d: 1, b: 6, c: 4, a: 14, x: 42 });
    const neuron = walk(NEURON);
    expect([neuron.w, neuron.x, neuron.b].map((v) => Number(v.toFixed(9)))).toEqual([1, -1.5, 0.5]);
  });

  it('loses what arrives too late', () => {
    const wires = wiresOf(DIAMOND.boxes, forward(DIAMOND.boxes, DIAMOND.inputs));
    const after = (order: string[]) => order.reduce((grad, name) => sendBack(name, wires, grad), { d: 1, b: 0, c: 0, a: 0, x: 0 } as Numbers);
    expect(after(['d', 'c', 'b', 'a']).x).toBe(42);
    // a still ends up with 14, but it had already sent on what it had.
    expect(after(['d', 'b', 'a', 'c'])).toMatchObject({ a: 14, x: 18 });
    expect(after(['d', 'c', 'a', 'b'])).toMatchObject({ a: 14, x: 24 });
  });

  it('knows who feeds whom', () => {
    expect(madeFrom('a', DIAMOND.boxes)).toEqual(['b', 'c']);
    expect(madeFrom('d', DIAMOND.boxes)).toEqual([]);
  });

  it('writes a product the way a person does', () => {
    expect(product(3, -2)).toBe('3 × (−2) = −6');
    expect(product(-1, 0)).toBe('−1 × 0 = 0');
  });
});
