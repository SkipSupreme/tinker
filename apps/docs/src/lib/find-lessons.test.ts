import { describe, expect, it } from 'vitest';
import all from '../generated/steps.json';
import { findLessons, OTHER_NAMES, wordsOf, type SearchedLesson, type SearchedStep } from './find-lessons';

const lesson = (title: string, more: Partial<SearchedLesson> = {}): SearchedLesson => ({ title, module: '', summary: '', concepts: [], steps: [], ...more });
const step = (title: string, more: Partial<SearchedStep> = {}): SearchedStep => ({ id: wordsOf(title).join('-'), title, terms: [], code: [], ...more });
const find = (lessons: SearchedLesson[], typed: string) => findLessons(new Map(lessons.map((l) => [l.title, l])), typed);
const titles = (lessons: SearchedLesson[], typed: string) => find(lessons, typed).map((h) => h.slug);

describe('the search', () => {
  it('puts a lesson that is called that before one that explains it, and that one before one that uses it', () => {
    const lessons = [
      lesson('Code', { steps: [step('In code', { code: ['softmax'] })] }),
      lesson('Scores', { steps: [step('One'), step('Shares', { terms: ['softmax'] })] }),
      lesson('Softmax'),
      lesson('Nothing'),
    ];
    expect(titles(lessons, 'softmax')).toEqual(['Softmax', 'Scores', 'Code']);
    expect(find(lessons, 'softmax')[1].step).toEqual({ id: 'share', title: 'Shares' });
  });

  it.each(['top-k', 'Top K', 'top_k', 'TOP-K'])('takes %s for the same thing', (typed) => {
    expect(titles([lesson('Cut off the tail', { concepts: ['top k'] }), lesson('The top of the tree')], typed)).toEqual(['Cut off the tail']);
  });

  it('starts where a word starts', () => {
    expect(titles([lesson('The discriminant'), lesson('NaN')], 'nan')).toEqual(['NaN']);
    expect(titles([lesson('Eigenvectors'), lesson('What is a vector?')], 'vectors')).toEqual(['What is a vector?']);
  });

  it('finds words that are in different places, when no place has all of them', () => {
    expect(titles([lesson('Softmax', { summary: 'It has a temperature.' }), lesson('Softmax again')], 'softmax temperature')).toEqual(['Softmax']);
  });

  it('knows other names', () => {
    expect(titles([lesson('Shortcuts', { concepts: ['residual connection'] })], 'Skip connections')).toEqual(['Shortcuts']);
  });

  it('finds nothing for nothing', () => {
    expect(find([lesson('Softmax')], ' - ')).toEqual([]);
    expect(find([lesson('Softmax')], 'gardening')).toEqual([]);
  });
});

describe('the search in the real course', () => {
  const files = import.meta.glob<string>('../content/lessons/*.mdx', { query: '?raw', import: 'default', eager: true });
  /** The page has the title, the summary and the concepts. Here they are in one piece. */
  const headOf = (slug: string) => files[`../content/lessons/${slug}.mdx`].split('\n---')[0];
  const course = new Map(Object.entries(all as Record<string, SearchedStep[]>).map(([slug, steps]) => [slug, lesson('', { steps, summary: headOf(slug) })]));

  it('finds every word that a lesson prints in bold, and the step that explains it', () => {
    const lost = [...course].flatMap(([slug, { steps }]) =>
      steps.flatMap((s) => s.terms.filter((term) => !findLessons(course, term).some((h) => h.slug === slug && h.step)).map((term) => `${slug}: ${term}`)),
    );
    expect(lost).toEqual([]);
  });

  it.each(Object.keys(OTHER_NAMES))('has something to show for %s', (other) => {
    expect(findLessons(course, other).length).toBeGreaterThan(0);
  });
});
