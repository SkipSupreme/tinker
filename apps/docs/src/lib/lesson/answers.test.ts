import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ user: null as { id: string } | null }));
vi.mock('../auth-state', () => ({ getSessionUser: async () => auth.user, isAuthed: async () => auth.user !== null }));
import { saveAnswer, sendUnsentAnswers } from './answers';

const answer = (step_id: string) => ({ step_id, answer: '3', rating: 'good' as const });
let sent: string[];
let status: number;

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  [sent, status, auth.user] = [[], 200, null];
  vi.stubGlobal('fetch', async (_path: string, init: { body: string }) => {
    sent.push((JSON.parse(init.body) as { step_id: string }).step_id);
    return new Response('{}', { status });
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('answers', () => {
  it('waits for an account, and then schedules what was answered without one', async () => {
    await saveAnswer(answer('a#1'));
    await saveAnswer(answer('a#2'));
    expect(sent).toEqual([]);
    auth.user = { id: 'ada' };
    await sendUnsentAnswers();
    await sendUnsentAnswers();
    expect(sent).toEqual(['a#1', 'a#2']);
  });

  it('keeps what did not arrive, and never sends it from another account', async () => {
    auth.user = { id: 'ada' };
    status = 503;
    await saveAnswer(answer('a#1'));
    [sent, status, auth.user] = [[], 200, { id: 'bob' }];
    await sendUnsentAnswers();
    expect(sent).toEqual([]);
    auth.user = { id: 'ada' };
    await sendUnsentAnswers();
    expect(sent).toEqual(['a#1']);
  });

  it('belongs to the first person who signs in, even if sending fails', async () => {
    await saveAnswer(answer('a#1'));
    [auth.user, status] = [{ id: 'ada' }, 503];
    await sendUnsentAnswers();
    [sent, status, auth.user] = [[], 200, { id: 'bob' }];
    await sendUnsentAnswers();
    expect(sent).toEqual([]);
  });

  it('forgets an answer the server will never take', async () => {
    await saveAnswer(answer('gone#1'));
    [auth.user, status] = [{ id: 'ada' }, 404];
    await sendUnsentAnswers();
    [sent, status] = [[], 200];
    await sendUnsentAnswers();
    expect(sent).toEqual([]);
  });
});
