import { describe, expect, it } from 'vitest';
import { findQuestion, gradeAnswer, type ChoiceQuestion, type NumberQuestion } from './step-manifest';

const shared = { lessonSlug: 'x', title: null, explained: null, promptHTML: '', hint: null, why: null, widget: false };
const number: NumberQuestion = { ...shared, answerType: 'check', answer: 0.75, tolerance: 0, percent: false, calculator: false, answerLabel: 'Answer', mistakes: [] };
const choice: ChoiceQuestion = {
  ...shared,
  answerType: 'choice',
  single: false,
  options: [false, true, false, true].map((correct) => ({ html: '', correct, why: null })),
};

describe('findQuestion', () => {
  it('finds a real question', () => {
    expect(findQuestion('a-fraction-is-one-number#reduce-18-over-24')).toMatchObject({ lessonSlug: 'a-fraction-is-one-number' });
  });
  it.each(['made-up#step', 'constructor', ''])('does not find %j', (id) => {
    expect(findQuestion(id)).toBeNull();
  });
});

describe('gradeAnswer', () => {
  it.each([['3/4', true], ['75%', true], ['0.7', false], ['', false], ['0.75; drop table', false]])('number: %j is %s', (typed, right) => {
    expect(gradeAnswer(number, typed)).toBe(right);
  });
  it('works out a calculation only where the question allows it', () => {
    const rounded = { ...number, answer: 4.174, tolerance: 0.01 };
    expect(gradeAnswer({ ...rounded, calculator: true }, 'ln(65)')).toBe(true);
    expect(gradeAnswer(rounded, 'ln(65)')).toBe(false);
  });
  it('reads a percentage as one only where the question asks for it', () => {
    expect(gradeAnswer({ ...number, answer: 37.5, percent: true }, '37.5%')).toBe(true);
    expect(gradeAnswer({ ...number, answer: 37.5 }, '37.5%')).toBe(false);
  });
  it.each([['1,3', true], ['3,1', true], ['1', false], ['1,2,3', false], ['1,3,9', false], ['', false]])('choice: %j is %s', (picked, right) => {
    expect(gradeAnswer(choice, picked)).toBe(right);
  });
});
