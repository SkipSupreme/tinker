import { describe, expect, it } from 'vitest';
import { apply, bothInChart, det, eigenlines, factor, fmt, gridAlong, inChart, inverse, labelSpot, matrixTex, outline, rotation, tenths, times, turnStretchTurn, wideBar, type Matrix } from './row-vectors';

const TURN: Matrix = [[0, 1], [-1, 0]];
const SHEAR: Matrix = [[1, 0], [1, 1]];

/** Fixed, so a failure can be repeated. */
function* someMatrices(): Generator<Matrix> {
  let seed = 7;
  const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 6 - 3;
  for (let i = 0; i < 200; i++) yield [[next(), next()], [next(), next()]];
}
const expectClose = (got: Matrix, want: Matrix) => got.flat().forEach((v, i) => expect(v).toBeCloseTo(want.flat()[i], 9));

describe('the row convention', () => {
  it('keeps where [1, 0] and [0, 1] land in the rows', () => {
    expect(apply([1, 0], [[2, 5], [1, 3]])).toEqual([2, 5]);
    expect(apply([0, 1], [[2, 5], [1, 3]])).toEqual([1, 3]);
  });

  it('matches NumPy: np.array([4, -1]) @ np.array([[2, 0], [1, 3]])', () => {
    expect(apply([4, -1], [[2, 0], [1, 3]])).toEqual([7, -3]);
  });

  it('reads a chain left to right', () => {
    expect(times(TURN, SHEAR)).toEqual([[1, 1], [-1, 0]]);
    expect(times(SHEAR, TURN)).toEqual([[0, 1], [-1, 1]]);
    expect(apply([2, 1], times(TURN, SHEAR))).toEqual(apply(apply([2, 1], TURN), SHEAR));
  });

  it('turns counterclockwise', () => {
    expectClose(rotation(Math.PI / 2), TURN);
  });
});

describe('inverse', () => {
  it('undoes the matrix, on either side', () => {
    for (const m of someMatrices()) {
      expectClose(times(m, inverse(m)!), [[1, 0], [0, 1]]);
      expectClose(times(inverse(m)!, m), [[1, 0], [0, 1]]);
    }
  });

  it('is null when the plane goes flat, even with rounding error', () => {
    expect(inverse([[2, 1], [1, 0.5]])).toBeNull();
    expect(det([[0.3, 0.1], [0.9, 0.3]])).not.toBe(0);
    expect(inverse([[0.3, 0.1], [0.9, 0.3]])).toBeNull();
  });
});

describe('turn, stretch, turn', () => {
  it('multiplies back to the matrix it came from', () => {
    for (const m of someMatrices()) {
      const { first, stretch, last } = turnStretchTurn(m);
      expectClose(times(times(rotation(first), [[stretch[0], 0], [0, stretch[1]]]), rotation(last)), m);
      expect(stretch[0]).toBeGreaterThanOrEqual(Math.abs(stretch[1]));
      expect(stretch[0] * stretch[1]).toBeCloseTo(det(m), 9);
    }
  });

  it('finds the golden ratio in a shear', () => {
    const { stretch } = turnStretchTurn(SHEAR);
    expect(stretch[0]).toBeCloseTo((1 + Math.sqrt(5)) / 2, 12);
    expect(stretch[1]).toBeCloseTo((Math.sqrt(5) - 1) / 2, 12);
  });
});

describe('eigenlines', () => {
  it('only stretches what it finds', () => {
    let found = 0;
    for (const m of [...someMatrices(), [[2, 0], [0, 2]], [[3, 0], [0, 2]], [[1, 0], [1, 1]], [[1, 1], [0, 1]]] as Matrix[]) {
      for (const { stretch, along } of eigenlines(m)) {
        found++;
        const [x, y] = apply(along, m);
        expect(x).toBeCloseTo(stretch * along[0], 9);
        expect(y).toBeCloseTo(stretch * along[1], 9);
        expect(Math.hypot(...along)).toBeCloseTo(1, 12);
      }
    }
    expect(found).toBeGreaterThan(100);
  });

  it('finds none in a turn', () => {
    expect(eigenlines(TURN)).toEqual([]);
  });

  // In decimals, two stretches that are equal come out a hair apart, or a hair past each other.
  it.each([[[1, 0], [1, 1]], [[1.1, 0], [0.3, 1.1]], [[0.7, 0.1], [-0.1, 0.9]], [[0.3, 0.1], [-0.1, 0.1]], [[1.7, 0.4], [-0.4, 0.9]]] as Matrix[])(
    'finds the one line of a matrix that has one: %j, %j',
    (...m) => expect(eigenlines(m as unknown as Matrix)).toHaveLength(1),
  );

  it('finds the left eigenvectors, not the textbook right ones', () => {
    const [doubles, halves] = eigenlines([[1.5, 0.5], [1, 1]]);
    expect([doubles.stretch, halves.stretch]).toEqual([2, 0.5]);
    expect(doubles.along[1] / doubles.along[0]).toBeCloseTo(1 / 2, 12);
    expect(halves.along[1] / halves.along[0]).toBeCloseTo(-1, 12);
  });
});

describe('the grid', () => {
  const linesIn = ({ d }: { d: string }) => d.split('M').length - 1;

  it('has a line at every whole number when nothing has moved', () => {
    const { d } = gridAlong([1, 0], [0, 1]);
    for (const y of [-2, -1, 0, 1, 2]) expect(d).toContain(`M-5 ${y}L5 ${y}`);
  });

  it('fills the chart when the plane is almost flat, and is one line when it is', () => {
    expect(linesIn(gridAlong([2, 1], [1.7, 1]))).toBeGreaterThan(2 * (4.4 / (0.3 / Math.sqrt(5))));
    expect(linesIn(gridAlong([0.3, 0.1], [0.9, 0.3]))).toBe(1);
    expect(linesIn(gridAlong([0, 0], [1, 1]))).toBe(0);
  });
});

describe('numbers on screen', () => {
  it('never shows a negative zero', () => {
    expect([fmt(-0.04), fmt(-0), fmt(-0.05, 2), fmt(-1.25, 2)]).toEqual(['0.0', '0.0', '−0.05', '−1.25']);
  });

  it('rounds a half up when the half was lost to rounding error', () => {
    expect(fmt(0.37499999999999994, 2)).toBe('0.38');
  });

  it('catches handles on whole numbers without trapping the arrow keys', () => {
    expect([1.93, 2.07, 1.9, 2.1, 0.44].map(tenths)).toEqual([2, 2, 1.9, 2.1, 0.4]);
    let x = 0;
    for (let i = 0; i < 25; i++) x = tenths(x + 0.1);
    expect(x).toBeCloseTo(2.5, 12);
  });

  it('writes a matrix out row by row', () => {
    expect(matrixTex([[1.5, 0.5], [1, -1]])).toBe('\\begin{bmatrix}1.5&0.5\\\\1&-1\\end{bmatrix}');
  });

  it('puts a negative factor in parentheses', () => {
    expect([factor(2), factor(-1), factor(-0.01)]).toEqual(['2.0', '(−1.0)', '0.0']);
  });

  it('keeps handles inside the chart, and the corner they share', () => {
    expect(inChart([9, -9])).toEqual([3.5, -2.1]);
    const [x, y] = bothInChart(() => [1, 1])([9, 9]);
    expect(x).toBeCloseTo(2.5, 12);
    expect(y).toBeCloseTo(1.1, 12);
  });

  it('outlines the ellipse a circle turns into, all the way round', () => {
    const ring = outline([[2, 0], [0, 0.5]], 1.5);
    ring.forEach(([[x, y], end], k) => {
      expect((x / 3) ** 2 + (y / 0.75) ** 2).toBeCloseTo(1, 12);
      expect(ring[(k + 1) % ring.length][0]).toEqual(end);
    });
  });

  it('rounds the ends of a bar only when it has a length', () => {
    const cap = (to: [number, number]) => wideBar([3, 1], to, 'red').svg['stroke-linecap'];
    expect(cap([3, 2])).toBe('round');
    expect(cap([3, 1])).toBe('butt');
    // Rounding leaves about this much at a right angle, and it should not show.
    expect(cap([3 + 1e-15, 1])).toBe('butt');
  });

  it('puts labels inside the chart and off the arrow', () => {
    for (const tip of [[3.5, 2.1], [-3.5, -2.1], [0, 2.1], [3.5, 0]] as const) {
      const [x, y] = labelSpot(tip, [[[0, 0], tip]]);
      expect(Math.abs(x)).toBeLessThan(3.6);
      expect(Math.abs(y)).toBeLessThan(2.2);
    }
  });
});
