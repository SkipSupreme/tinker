/**
 * The placement quiz: its questions, and where each level sends you.
 *
 * Seven levels, from arithmetic to probability. engine.ts searches them for the
 * lowest one the learner has not shown they know, and that level's module is
 * where they start.
 *
 * Each question has exactly one right option. A wrong option with a
 * `misconception` is there because it is the answer that mistake gives. The
 * learner never sees that note, so keep it honest for whoever edits this next.
 * Math is plain Unicode (x², √, π), because these are too short to need KaTeX.
 */

export type Level = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface Choice {
  text: string;
  correct?: boolean;
  /** The mistake that leads to this option. */
  misconception?: string;
}

export interface DiagnosticItem {
  id: string;
  level: Level;
  /** A level opens with `core` questions, and a `hard` one settles it when they got one of two. */
  difficulty: 'easy' | 'core' | 'hard';
  prompt: string;
  choices: Choice[];
}

/** What each level is called, and the module that teaches it. */
export const LEVELS: Record<Level, { strand: string; entryModule: string }> = {
  1: { strand: 'Arithmetic', entryModule: 'm1-pre-algebra' },
  2: { strand: 'Algebra', entryModule: 'm2-algebra' },
  3: { strand: 'Functions and angles', entryModule: 'm3-trigonometry' },
  4: { strand: 'Limits and slopes', entryModule: 'm4-precalc' },
  5: { strand: 'Derivatives', entryModule: 'm5-calculus' },
  6: { strand: 'Vectors and gradients', entryModule: 'm6-multivariable' },
  7: { strand: 'Probability', entryModule: 'm8-probability' },
};

/** For someone who knows all seven. The quiz does not ask about information theory, so they start there. */
export const CLEARED_ALL = 'm9-information-theory';

export const ITEMS: DiagnosticItem[] = [
  // ---------------------------------------------------------------- Level 1
  {
    id: 'l1-frac-add',
    level: 1,
    difficulty: 'core',
    prompt: 'What is 1/2 + 1/3?',
    choices: [
      { text: '5/6', correct: true },
      { text: '2/5', misconception: 'adds numerators and denominators straight across' },
      { text: '1/6' },
      { text: '3/5' },
    ],
  },
  {
    id: 'l1-order-ops',
    level: 1,
    difficulty: 'easy',
    prompt: 'Evaluate 2 + 3 × 4.',
    choices: [
      { text: '14', correct: true },
      { text: '20', misconception: 'left-to-right, ignores operator precedence' },
      { text: '24' },
      { text: '9' },
    ],
  },
  {
    id: 'l1-neg',
    level: 1,
    difficulty: 'core',
    prompt: 'Evaluate −3 − (−7).',
    choices: [
      { text: '4', correct: true },
      { text: '−10', misconception: 'treats minus-a-negative as more negative' },
      { text: '−4' },
      { text: '10' },
    ],
  },
  {
    id: 'l1-percent',
    level: 1,
    difficulty: 'core',
    prompt: 'What is 15% of 80?',
    choices: [
      { text: '12', correct: true },
      { text: '1.2', misconception: 'misplaces the decimal (0.015 for 0.15)' },
      { text: '5.33' },
      { text: '15' },
    ],
  },
  {
    id: 'l1-frac-div',
    level: 1,
    difficulty: 'hard',
    prompt: 'What is (3/4) ÷ (1/2)?',
    choices: [
      { text: '3/2', correct: true },
      { text: '3/8', misconception: 'multiplies instead of inverting the divisor' },
      { text: '2/3' },
      { text: '4/3' },
    ],
  },
  {
    id: 'l1-exp',
    level: 1,
    difficulty: 'easy',
    prompt: 'What is 2³?',
    choices: [
      { text: '8', correct: true },
      { text: '6', misconception: 'multiplies base by exponent' },
      { text: '9' },
      { text: '5' },
    ],
  },

  // ---------------------------------------------------------------- Level 2
  {
    id: 'l2-solve-linear',
    level: 2,
    difficulty: 'easy',
    prompt: 'Solve for x: 3x − 7 = 11.',
    choices: [
      { text: '6', correct: true },
      { text: '4/3', misconception: 'subtracts 7 instead of adding it (sign error)' },
      { text: '18', misconception: 'solves 3x = 18 but forgets to divide by 3' },
      { text: '2' },
    ],
  },
  {
    id: 'l2-expand',
    level: 2,
    difficulty: 'core',
    prompt: 'Expand (a + b)².',
    choices: [
      { text: 'a² + 2ab + b²', correct: true },
      { text: 'a² + b²', misconception: 'false distributivity: squares each term' },
      { text: 'a² + ab + b²' },
      { text: '2a + 2b' },
    ],
  },
  {
    id: 'l2-factor',
    level: 2,
    difficulty: 'core',
    prompt: 'Which is a factor of x² + 5x + 6?',
    choices: [
      { text: '(x + 2)', correct: true },
      { text: '(x − 2)', misconception: 'sign error in factoring a positive constant term' },
      { text: '(x + 5)' },
      { text: '(x + 1)' },
    ],
  },
  {
    id: 'l2-exp-laws',
    level: 2,
    difficulty: 'core',
    prompt: 'Simplify x⁵ / x², for x ≠ 0.',
    choices: [
      { text: 'x³', correct: true },
      { text: 'x²·⁵', misconception: 'divides the exponents' },
      { text: 'x⁷', misconception: 'adds the exponents' },
      { text: 'x¹⁰' },
    ],
  },
  {
    id: 'l2-log',
    level: 2,
    difficulty: 'hard',
    prompt: 'What is log₂(8)?',
    choices: [
      { text: '3', correct: true },
      { text: '4', misconception: 'computes 8 ÷ 2' },
      { text: '16' },
      { text: '1/3' },
    ],
  },
  {
    id: 'l2-log-product',
    level: 2,
    difficulty: 'hard',
    prompt: 'Which expression equals log(a) + log(b)?',
    choices: [
      { text: 'log(ab)', correct: true },
      { text: 'log(a + b)', misconception: 'confuses log of a product with log of a sum' },
      { text: 'log(a) · log(b)' },
      { text: 'log(a / b)' },
    ],
  },

  // ---------------------------------------------------------------- Level 3
  {
    id: 'l3-fn-eval',
    level: 3,
    difficulty: 'easy',
    prompt: 'If f(x) = x² − 3, what is f(4)?',
    choices: [
      { text: '13', correct: true },
      { text: '5', misconception: 'reads x² as 2x' },
      { text: '19', misconception: 'computes 4² + 3' },
      { text: '8' },
    ],
  },
  {
    id: 'l3-composition',
    level: 3,
    difficulty: 'core',
    prompt: 'If f(x) = 2x and g(x) = x + 1, what is f(g(3))?',
    choices: [
      { text: '8', correct: true },
      { text: '7', misconception: 'applies f then g (composition order reversed)' },
      { text: '14' },
      { text: '4', misconception: 'evaluates only the inner function' },
    ],
  },
  {
    id: 'l3-inverse',
    level: 3,
    difficulty: 'hard',
    prompt: 'If f(x) = 3x + 6, what is the inverse f⁻¹(x)?',
    choices: [
      { text: '(x − 6) / 3', correct: true },
      { text: '1 / (3x + 6)', misconception: 'confuses inverse function with reciprocal' },
      { text: '3x − 6' },
      { text: '(x + 6) / 3' },
    ],
  },
  {
    id: 'l3-fxh',
    level: 3,
    difficulty: 'hard',
    prompt: 'For f(x) = x², what is f(x + h)?',
    choices: [
      { text: 'x² + 2xh + h²', correct: true },
      { text: 'x² + h', misconception: 'treats f(x + h) as f(x) + h' },
      { text: 'x² + h²' },
      { text: 'x² + 2x + h' },
    ],
  },
  {
    id: 'l3-radian',
    level: 3,
    difficulty: 'core',
    prompt: 'π radians is how many degrees?',
    choices: [
      { text: '180°', correct: true },
      { text: '90°', misconception: 'confuses π with π/2' },
      { text: '360°', misconception: 'confuses π with 2π (a full turn)' },
      { text: '57.3°' },
    ],
  },
  {
    id: 'l3-sin',
    level: 3,
    difficulty: 'core',
    prompt: 'What is sin(π/2)?',
    choices: [
      { text: '1', correct: true },
      { text: '0', misconception: 'confuses sin(π/2) with sin(0) or sin(π)' },
      { text: '1/2' },
      { text: '√2 / 2' },
    ],
  },

  // ---------------------------------------------------------------- Level 4
  {
    id: 'l4-slope',
    level: 4,
    difficulty: 'easy',
    prompt: 'On a position-vs-time graph, where the curve is steepest, the speed is ___.',
    choices: [
      { text: 'highest there', correct: true },
      { text: 'zero there', misconception: 'associates steep slope with a turning point' },
      { text: 'lowest there' },
      { text: 'undefined there' },
    ],
  },
  {
    id: 'l4-limit',
    level: 4,
    difficulty: 'hard',
    prompt: 'As x gets closer and closer to 2, the value of (x² − 4)/(x − 2) approaches ___.',
    choices: [
      { text: '4', correct: true },
      { text: 'nothing, because it is 0/0', misconception: 'reads the indeterminate form as no limit' },
      { text: '0' },
      { text: '2' },
    ],
  },
  {
    id: 'l4-local-linear',
    level: 4,
    difficulty: 'core',
    prompt: 'Zoom far enough into a smooth curve at one point and it starts to look like ___.',
    choices: [
      { text: 'a straight line', correct: true },
      { text: 'a single point', misconception: 'misses local linearity (the basis of the derivative)' },
      { text: 'a parabola' },
      { text: 'a circle' },
    ],
  },
  {
    id: 'l4-rate',
    level: 4,
    difficulty: 'core',
    prompt: 'A tank fills fast at first, then the depth levels off. Over time, the RATE the depth rises is ___.',
    choices: [
      { text: 'decreasing', correct: true },
      { text: 'increasing', misconception: 'confuses rising depth with a rising rate' },
      { text: 'constant' },
      { text: 'negative' },
    ],
  },
  {
    id: 'l4-tangent',
    level: 4,
    difficulty: 'core',
    prompt: 'The slope of the line just touching y = x² at x = 0 is ___.',
    choices: [
      { text: '0', correct: true },
      { text: '1', misconception: 'guesses a unit slope at the origin' },
      { text: '2' },
      { text: 'undefined' },
    ],
  },
  {
    id: 'l4-inst',
    level: 4,
    difficulty: 'hard',
    prompt: 'Average speed is distance ÷ time over a trip. Instantaneous speed is that same idea with the time interval ___.',
    choices: [
      { text: 'shrinking toward zero', correct: true },
      { text: 'stretched over the whole trip', misconception: 'does not see the instant as a limit' },
      { text: 'fixed at one hour' },
      { text: 'set to the maximum' },
    ],
  },

  // ---------------------------------------------------------------- Level 5
  {
    id: 'l5-power',
    level: 5,
    difficulty: 'core',
    prompt: 'What is the slope of y = x³ at x = 2?',
    choices: [
      { text: '12', correct: true },
      { text: '8', misconception: 'gives the height of the curve there' },
      { text: '6', misconception: 'multiplies 3 by 2 and forgets the square' },
      { text: '4', misconception: 'drops the power by one and forgets to multiply by 3' },
    ],
  },
  {
    id: 'l5-chain',
    level: 5,
    difficulty: 'core',
    prompt: 'What is the derivative of (3x + 1)²?',
    choices: [
      { text: '6(3x + 1)', correct: true },
      { text: '2(3x + 1)', misconception: 'leaves out the slope of the inside' },
      { text: '9', misconception: 'squares the slope of the inside' },
      { text: '2x(3x + 1)' },
    ],
  },
  {
    id: 'l5-minimum',
    level: 5,
    difficulty: 'core',
    prompt: 'A smooth curve reaches its lowest point at x = 3, where its height is 5. What is its slope there?',
    choices: [
      { text: '0', correct: true },
      { text: '3', misconception: 'confuses the slope with the place' },
      { text: '5', misconception: 'confuses the slope with the height' },
      { text: 'As negative as it gets', misconception: 'expects the lowest point to have the lowest slope' },
    ],
  },
  {
    id: 'l5-exp',
    level: 5,
    difficulty: 'easy',
    prompt: 'Which of these is its own derivative?',
    choices: [
      { text: 'eˣ', correct: true },
      { text: 'x²' },
      { text: 'sin x', misconception: 'remembers that sine comes back, which takes four derivatives' },
      { text: 'ln x' },
    ],
  },
  {
    id: 'l5-product',
    level: 5,
    difficulty: 'hard',
    prompt: 'What is the derivative of x · sin x?',
    choices: [
      { text: 'sin x + x · cos x', correct: true },
      { text: 'cos x', misconception: 'multiplies the two derivatives' },
      { text: 'x · cos x', misconception: 'only takes the derivative of the second part' },
      { text: '1 + cos x', misconception: 'adds the two derivatives' },
    ],
  },
  {
    id: 'l5-second',
    level: 5,
    difficulty: 'hard',
    prompt: 'A curve keeps rising, but less and less steeply. Its second derivative is ___.',
    choices: [
      { text: 'negative', correct: true },
      { text: 'positive', misconception: 'confuses rising with a rising slope' },
      { text: 'zero' },
      { text: 'the same as its first derivative' },
    ],
  },

  // ---------------------------------------------------------------- Level 6
  {
    id: 'l6-dot',
    level: 6,
    difficulty: 'core',
    prompt: 'What is the dot product of (1, 2) and (3, 4)?',
    choices: [
      { text: '11', correct: true },
      { text: '(3, 8)', misconception: 'multiplies the entries and forgets to add them up' },
      { text: '10', misconception: 'adds all four numbers' },
      { text: '24', misconception: 'multiplies all four numbers' },
    ],
  },
  {
    id: 'l6-length',
    level: 6,
    difficulty: 'easy',
    prompt: 'How long is the vector (3, 4)?',
    choices: [
      { text: '5', correct: true },
      { text: '7', misconception: 'adds the entries' },
      { text: '25', misconception: 'forgets the square root' },
      { text: '12' },
    ],
  },
  {
    id: 'l6-partial',
    level: 6,
    difficulty: 'core',
    prompt: 'If f(x, y) = x²y, what is its partial derivative with respect to x?',
    choices: [
      { text: '2xy', correct: true },
      { text: 'x²', misconception: 'takes the derivative with respect to y' },
      { text: '2x', misconception: 'drops the y, as if its derivative were being taken too' },
      { text: '2xy + x²', misconception: 'adds both partial derivatives' },
    ],
  },
  {
    id: 'l6-shape',
    level: 6,
    difficulty: 'core',
    prompt: 'A has 2 rows and 3 columns. B has 3 rows and 4 columns. What size is the matrix product AB?',
    choices: [
      { text: '2 rows, 4 columns', correct: true },
      { text: '3 rows, 3 columns', misconception: 'keeps the inner sizes instead of the outer ones' },
      { text: '6 rows, 12 columns', misconception: 'multiplies the sizes' },
      { text: "They can't be multiplied" },
    ],
  },
  {
    id: 'l6-right-angle',
    level: 6,
    difficulty: 'easy',
    prompt: 'Two arrows, neither of length zero, have a dot product of 0. What does that tell you?',
    choices: [
      { text: 'They are at a right angle', correct: true },
      { text: 'They point the same way', misconception: 'reads zero as "no difference"' },
      { text: 'They are the same length' },
      { text: 'One is twice as long as the other' },
    ],
  },
  {
    id: 'l6-gradient',
    level: 6,
    difficulty: 'hard',
    prompt: 'You are standing on a hillside. The gradient of the height points ___.',
    choices: [
      { text: 'the steepest way up from where you stand', correct: true },
      { text: 'straight at the top of the hill', misconception: 'confuses the steepest local direction with the direction of the peak' },
      { text: 'the way water would run', misconception: 'sign error: that is minus the gradient' },
      { text: 'along the level path' },
    ],
  },

  // ---------------------------------------------------------------- Level 7
  {
    id: 'l7-two-coins',
    level: 7,
    difficulty: 'core',
    prompt: 'You flip two fair coins. What is the probability of getting two heads?',
    choices: [
      { text: '1/4', correct: true },
      { text: '1/2', misconception: 'does not multiply independent probabilities' },
      { text: '1/3', misconception: 'treats HT and TH as one outcome (3 cases)' },
      { text: '2/3' },
    ],
  },
  {
    id: 'l7-gambler',
    level: 7,
    difficulty: 'core',
    prompt: 'A fair coin lands heads 5 times in a row. The probability the next flip is heads is ___.',
    choices: [
      { text: '1/2', correct: true },
      { text: 'less than 1/2, because tails is due', misconception: "the gambler's fallacy" },
      { text: 'more than 1/2, because heads is on a run', misconception: 'hot-hand fallacy' },
      { text: '1/32' },
    ],
  },
  {
    id: 'l7-ev',
    level: 7,
    difficulty: 'hard',
    prompt: 'You roll one fair six-sided die and win its face value in dollars. The expected payout is ___.',
    choices: [
      { text: '$3.50', correct: true },
      { text: '$3', misconception: 'guesses the middle face value' },
      { text: '$21', misconception: 'sums the faces but forgets to divide by 6' },
      { text: '$6' },
    ],
  },
  {
    id: 'l7-cond',
    level: 7,
    difficulty: 'hard',
    prompt: 'Draw one card from a standard deck. Given that it is a face card (J, Q, K), the probability it is a King is ___.',
    choices: [
      { text: '1/3', correct: true },
      { text: '1/13', misconception: 'ignores the condition (uses unconditional P)' },
      { text: '1/4' },
      { text: '3/4' },
    ],
  },
  {
    id: 'l7-dist',
    level: 7,
    difficulty: 'easy',
    prompt: 'On a bell-shaped (normal) distribution, most of the data lies ___.',
    choices: [
      { text: 'near the mean', correct: true },
      { text: 'out at the extremes', misconception: 'inverts where mass concentrates' },
      { text: 'evenly across all values' },
      { text: 'below zero' },
    ],
  },
  {
    id: 'l7-range',
    level: 7,
    difficulty: 'easy',
    prompt: 'Which of these can NOT be a probability?',
    choices: [
      { text: '1.4', correct: true },
      { text: '0.99', misconception: 'thinks probabilities cannot be close to 1' },
      { text: '0' },
      { text: '1' },
    ],
  },
];
