/** Every question in the course. scripts/gen-step-prompts.mjs writes and checks the file. */
import json from '../generated/step-prompts.json?raw';
import { gradeNumber } from '../lib/answer';

interface Shared {
  lessonSlug: string;
  title: string | null;
  /** The step that explains it, as it is called in the address of the lesson. */
  explained: string | null;
  promptHTML: string;
  hint: string | null;
  why: string | null;
  /** The lesson had a widget here, which review cannot show. */
  widget: boolean;
}
export interface NumberQuestion extends Shared {
  answerType: 'check';
  answer: number;
  tolerance: number;
  percent: boolean;
  calculator: boolean;
  answerLabel: string;
  mistakes: { value: number; says: string }[];
}
export interface ChoiceQuestion extends Shared {
  answerType: 'choice';
  single: boolean;
  options: { html: string; correct: boolean; why: string | null }[];
}
export type Question = NumberQuestion | ChoiceQuestion;

// As text and only when it's needed, because it is 3 MB, and the same thing as a script
// kept every new copy of the Worker busy three times as long, whatever it was asked for.
let questions: Record<string, Question> | null = null;
export function findQuestion(stepId: string): Question | null {
  questions ??= JSON.parse(json) as Record<string, Question>;
  return Object.hasOwn(questions, stepId) ? questions[stepId] : null;
}

/**
 * Grades what the browser sent: the typed text for a number, or the positions
 * of the picked options ("1,3"). An empty answer means the learner asked to see it.
 */
export function gradeAnswer(question: Question, submitted: string): boolean {
  if (question.answerType === 'check') return gradeNumber(submitted, { ...question, mistakes: question.mistakes.map((m) => m.value) }) === 'right';
  const right = question.options.flatMap((o, i) => (o.correct ? [String(i)] : []));
  const picked = new Set(submitted.split(','));
  return picked.size === right.length && right.every((i) => picked.has(i));
}
