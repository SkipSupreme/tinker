import { afterEach, beforeEach, expect, it } from 'vitest';
import { makeTestDb, type TestDb } from '../../tests/support/d1';
import { getNote, saveNote } from './notes';
import { note, user as userTbl } from './schema';

const USER = 'u-notes';
const NOW = new Date('2026-06-01T00:00:00Z');
let db: TestDb;
beforeEach(async () => {
  db = makeTestDb();
  await db.client.insert(userTbl).values({ id: USER, email: 'a@b.co', createdAt: NOW, updatedAt: NOW });
});
afterEach(() => db.close());

const save = (body: string, basedOn: Date | null) => saveNote(db.client, USER, 'derivative', body, basedOn, NOW);

it('has nothing until something is written', async () => {
  expect(await getNote(db.client, USER, 'derivative')).toBeNull();
  expect(await save('hello', null)).toEqual({ saved: true, updatedAt: NOW });
  expect(await getNote(db.client, USER, 'derivative')).toEqual({ body: 'hello', updatedAt: NOW });
});

it('saves over the version it was based on, and gives every version its own date', async () => {
  await save('one', null);
  // The same millisecond, on purpose.
  const two = await save('two', NOW);
  expect(two).toEqual({ saved: true, updatedAt: new Date(NOW.getTime() + 1) });
  expect((await getNote(db.client, USER, 'derivative'))!.body).toBe('two');
});

it.each([
  ['an older version', NOW],
  ['no version at all', null],
])('never writes over newer words with something based on %s', async (_name, basedOn) => {
  await save('one', null);
  await save('from the phone', NOW);
  const current = { body: 'from the phone', updatedAt: new Date(NOW.getTime() + 1) };
  expect(await save('from the laptop', basedOn)).toEqual({ saved: false, current });
  expect(await getNote(db.client, USER, 'derivative')).toEqual(current);
});

it('takes the same save twice, for when the first answer got lost', async () => {
  await save('one', null);
  const first = await save('two', NOW);
  expect(await save('two', NOW)).toEqual(first);
});

it('starts again when the note has been deleted meanwhile', async () => {
  await save('one', null);
  await db.client.delete(note);
  expect((await save('two', NOW)).saved).toBe(true);
});
