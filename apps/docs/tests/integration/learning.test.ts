import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import questions from '../../src/generated/step-prompts.json';
import * as state from '../../src/pages/api/me/state';
import * as ideas from '../../src/pages/api/modules/[moduleSlug]/key-idea';
import * as notes from '../../src/pages/api/notes/[lesson]';
import * as placement from '../../src/pages/api/placement';
import * as progress from '../../src/pages/api/progress';
import * as answers from '../../src/pages/api/steps/answer';
import { stepCheck, stepIdAlias } from '../../src/server/schema';
import { collections } from '../support/astro-content';
import { browser } from '../support/auth';
import { makeTestDb, type TestDb } from '../support/d1';

vi.mock('../../src/server/email', () => ({ sendPasswordReset: async () => {} }));

const [STEP, { lessonSlug: LESSON }] = Object.entries(questions)[0];
Object.assign(collections, {
  modules: [{ id: 'm1', data: { course: 'ml-math', order: 1 } }],
  lessons: [{ id: LESSON, data: { module: 'm1' } }, { id: 'not-yet', data: { module: 'm1', draft: true } }],
});

let db: TestDb;
let ada: ReturnType<typeof browser>;
let id: string;
beforeEach(async () => {
  db = makeTestDb();
  ada = browser(db);
  await ada.signUp('ada@example.com', 'correcthorse1');
  id = await ada.id();
});
afterEach(() => db.close());

const known = { firstSeen: Date.UTC(2026, 4, 1), lastSeen: Date.UTC(2026, 4, 3), finished: Date.UTC(2026, 4, 2), restarts: 0, steps: ['a'] };
const answer = (over: object = {}) => ({ id: 'an-answer', step_id: STEP, answer: '1', rating: 'good', ago: 0, review: false, ...over });
const theState = async (): Promise<{ lessons: object; placement: unknown }> => (await ada.call(state, 'GET', '/api/me/state')).json();

it('gives back the progress and the placement it was sent', async () => {
  expect(await theState()).toEqual({ lessons: {}, placement: null });
  expect((await ada.call(progress, 'POST', '/api/progress', { as: id, body: { lessons: [{ slug: LESSON, ...known }] } })).status).toBe(200);
  const quiz = { course_slug: 'ml-math', entry_module: 'm1', entry_level: 1, items_answered: 4, strands: [], frontier: { lo: 0, hi: 1 }, taken_at: '2026-05-01T12:00:00.000Z' };
  expect((await ada.call(placement, 'POST', '/api/placement', { as: id, body: quiz })).status).toBe(204);
  expect(await theState()).toEqual({ lessons: { [LESSON]: known }, placement: { entry_module: 'm1', taken_at: quiz.taken_at } });
  expect((await ada.call(placement, 'POST', '/api/placement', { as: id, body: { ...quiz, course_slug: 'another' } })).status).toBe(400);
});

it('keeps the good rows when others are unreadable, unknown or unfinished lessons', async () => {
  const lessons = [{ slug: 'gone', ...known }, { slug: 'not-yet', ...known }, { slug: LESSON, lastSeen: 'yesterday' }, null, { slug: LESSON, ...known }];
  const said = vi.spyOn(console, 'error').mockImplementation(() => {});
  const res = await ada.call(progress, 'POST', '/api/progress', { as: id, body: { lessons } });
  expect(await res.json()).toEqual({ misread: [LESSON] });
  expect(said).toHaveBeenCalledOnce();
  said.mockRestore();
  expect((await theState()).lessons).toEqual({ [LESSON]: known });
});

it('records an answer once, however often it is sent', async () => {
  for (let i = 0; i < 2; i++) expect((await ada.call(answers, 'POST', '/api/steps/answer', { as: id, body: answer() })).status).toBe(204);
  expect(await db.client.select().from(stepCheck)).toHaveLength(1);
  expect((await ada.call(answers, 'POST', '/api/steps/answer', { as: id, body: answer({ id: 'another-one', step_id: 'gone#question' }) })).status).toBe(404);
});

it('asks a page from before December 2026 to hold on to its answers, and refuses anything else it cannot read', async () => {
  const old = { step_id: STEP, lesson_slug: LESSON, module_slug: 'm1', answer: '1', is_correct: true, rating: 'good' };
  const send = async (body: object) => (await ada.call(answers, 'POST', '/api/steps/answer', { as: id, body })).status;
  expect(await send(old)).toBe(503);
  expect(await send(answer({ answer: 'x'.repeat(65) }))).toBe(400);
  expect(await send(answer({ rating: 'great' }))).toBe(400);
  expect(await db.client.select().from(stepCheck)).toEqual([]);
});

it('takes an answer that has waited since before its question was renamed', async () => {
  await db.client.insert(stepIdAlias).values({ oldStepId: 'old#name', newStepId: STEP, renamedAt: new Date() });
  expect((await ada.call(answers, 'POST', '/api/steps/answer', { as: id, body: answer({ step_id: 'old#name', ago: 3_600_000 }) })).status).toBe(204);
  const [kept] = await db.client.select().from(stepCheck);
  expect(kept.stepId).toBe(STEP);
  expect(Date.now() - kept.createdAt.getTime()).toBeGreaterThanOrEqual(3_600_000 - 1000);
});

it('keeps one takeaway for each module, and an empty one takes it back', async () => {
  const about = { as: id, params: { moduleSlug: 'm1' } };
  const now = async () => ((await (await ada.call(ideas, 'GET', '/api/modules/m1/key-idea', about)).json()) as { text: string }).text;
  const save = async (text: string, ago = 0) => ((await (await ada.call(ideas, 'PUT', '/api/modules/m1/key-idea', { ...about, body: { text, ago } })).json()) as { text: string }).text;
  for (const text of ['Do the same to both sides.', 'Whatever you do to one side, do to the other.', '']) {
    expect(await save(text)).toBe(text);
    expect(await now()).toBe(text);
  }
  // Written on a phone an hour ago, and only sent now.
  expect(await save('From the train.', 3_600_000)).toBe('');
  expect(await now()).toBe('');
});

// Two people share a computer, and one signs in while the other's page is still open.
it('refuses work that belongs to somebody else', async () => {
  const calls = [
    ada.call(progress, 'POST', '/api/progress', { as: 'bob', body: { lessons: [{ slug: LESSON, ...known }] } }),
    ada.call(answers, 'POST', '/api/steps/answer', { as: 'bob', body: answer() }),
    ada.call(notes, 'PUT', `/api/notes/${LESSON}`, { as: 'bob', params: { lesson: LESSON }, body: { body: 'hello', based_on: null } }),
  ];
  expect((await Promise.all(calls)).map((r) => r.status)).toEqual([412, 412, 412]);
  expect(await theState()).toEqual({ lessons: {}, placement: null });
});

it('keeps both sides when two devices change the same note', async () => {
  const save = (body: string, based_on: string | null) => ada.call(notes, 'PUT', `/api/notes/${LESSON}`, { as: id, params: { lesson: LESSON }, body: { body, based_on } });
  const first = (await (await save('one', null)).json()) as { updatedAt: string };
  expect((await save('two', first.updatedAt)).status).toBe(200);
  const late = await save('three', first.updatedAt);
  expect(late.status).toBe(409);
  expect(await late.json()).toMatchObject({ body: 'two' });
  expect((await save('x'.repeat(100_001), null)).status).toBe(413);
});
