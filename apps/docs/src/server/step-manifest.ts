/** Every question in the course. scripts/gen-step-prompts.mjs writes and checks the file. */
import raw from '../generated/step-prompts.json';
import { gradeNumber } from '../lib/answer';

interface Shared {
  lessonSlug: string;
  title: string | null;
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
  answerLabel: string;
  mistakes: { value: number; says: string }[];
}
export interface ChoiceQuestion extends Shared {
  answerType: 'choice';
  single: boolean;
  options: { html: string; correct: boolean; why: string | null }[];
}
export type Question = NumberQuestion | ChoiceQuestion;

const questions = raw as Record<string, Question>;

export const findQuestion = (stepId: string): Question | null => (Object.hasOwn(questions, stepId) ? questions[stepId] : null);

/**
 * Grades what the browser sent: the typed text for a number, or the positions
 * of the picked options ("1,3"). An empty answer means the learner asked to see it.
 */
export function gradeAnswer(question: Question, submitted: string): boolean {
  if (question.answerType === 'check') return gradeNumber(submitted, question) === 'right';
  const right = question.options.flatMap((o, i) => (o.correct ? [String(i)] : []));
  const picked = new Set(submitted.split(','));
  return picked.size === right.length && right.every((i) => picked.has(i));
}
