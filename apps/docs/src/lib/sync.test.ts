import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ signedIn: true }));
vi.mock('./auth-state', () => ({ isAuthed: async () => auth.signedIn, getSessionUser: async () => (auth.signedIn ? { id: 'ada' } : null) }));
import { recordLocalFinish, readLocalLessons } from './local-progress';
import { savePlacement, sync } from './sync';

let store: Map<string, string>;
let requests: { path: string; body: unknown }[];
let status: number;
beforeEach(() => {
  [store, requests, status, auth.signedIn] = [new Map(), [], 200, true];
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  vi.stubGlobal('fetch', async (path: string, init: { body: string }) => {
    requests.push({ path, body: JSON.parse(init.body) });
    return new Response('{}', { status });
  });
});
afterEach(() => vi.unstubAllGlobals());
const placement = { entry_module: 'm2-algebra' };

it('keeps the quiz result here until there is an account for it', async () => {
  auth.signedIn = false;
  await savePlacement(placement);
  expect(requests).toEqual([]);
  auth.signedIn = true;
  await sync();
  expect(requests).toEqual([{ path: '/api/placement', body: placement }]);
  expect(store.get('tinker:placement')).toBeUndefined();
});

it('saves the quiz result to the account when the browser stores nothing', async () => {
  const blocked = () => { throw new Error('SecurityError'); };
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
  await savePlacement(placement);
  expect(requests).toEqual([{ path: '/api/placement', body: placement }]);
});

it.each([
  [503, true],
  [400, false],
])('after a %i, keeping the quiz result is %s', async (code, kept) => {
  status = code;
  await savePlacement(placement);
  expect(store.has('tinker:placement')).toBe(kept);
});

it('keeps lessons that did not arrive', async () => {
  recordLocalFinish('a');
  status = 503;
  await sync();
  expect(readLocalLessons()).toHaveLength(1);
  status = 200;
  await sync();
  expect(readLocalLessons()).toEqual([]);
});
