import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeAccount } from '../../tests/support/account';
import { makeWindow } from '../../tests/support/window';
import { mergeLessons, newRecord, startedOver, stepsDone, withStep, type LessonRecord } from './lesson-record';

let server: ReturnType<typeof makeAccount>['server'];
let browser: ReturnType<typeof makeWindow>;
beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-06-01T12:00:00Z') });
  const made = makeAccount();
  server = made.server;
  browser = makeWindow(made.reply);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type Tab = Awaited<ReturnType<typeof browser.open>>;
const NAMES = ['one', 'two', 'three'];
/** Does a step on a page that has been open for a while, or on one that opens for it. */
const step = (tab: Tab, name: string, page = tab.lessonPage('a')) => {
  page.change((r, now) => withStep(r, name, NAMES, now));
  return page.now()!;
};
const answer = (tab: Tab, step_id: string, rating: 'good' | 'again' = 'good') => tab.addAnswer({ step_id, answer: '3', rating, answered_at: Date.now(), review: false });
/** What the quiz writes down. */
const quiz = (entry_module: string, taken_at = '2026-06-01T10:00:00Z') => ({ course_slug: 'ml-math', entry_module, entry_level: 2, items_answered: 6, strands: [], frontier: { lo: 1, hi: 2 }, taken_at });
const settle = () => vi.advanceTimersByTimeAsync(50);
const signedIn = async (user: string) => {
  server.user = user;
  const tab = await browser.open();
  await tab.checkSession();
  return tab;
};

describe('a lesson', () => {
  it('is finished with its last step, and stays finished when it gains one', () => {
    const r = NAMES.reduce((before, name, i) => withStep(before, name, NAMES, 10 + i), newRecord(1));
    expect(r.finished).toBe(12);
    expect(stepsDone(r, [...NAMES, 'new'])).toEqual([true, true, true, true]);
  });

  it('starts over with nothing done, and keeps the day it was first finished', () => {
    const done = NAMES.reduce((before, name) => withStep(before, name, NAMES, 5), newRecord(1));
    const again = startedOver(done);
    expect(stepsDone(again, NAMES)).toEqual([false, false, false]);
    // A device that hasn't heard yet can't bring the old steps back.
    expect(stepsDone(mergeLessons(again, done), NAMES)).toEqual([false, false, false]);
    expect(NAMES.reduce((before, name) => withStep(before, name, NAMES, 9), again).finished).toBe(5);
  });

  it('counts what was done before signing in, however often the account has started it over', () => {
    const guest: LessonRecord = { ...newRecord(1), steps: ['one'], guest: true };
    const account = { ...newRecord(2), restarts: 2, steps: ['two'] };
    for (const both of [mergeLessons(guest, account), mergeLessons(account, guest)]) {
      expect(both).toMatchObject({ restarts: 2, steps: ['one', 'two'] });
      expect(both).not.toHaveProperty('guest');
    }
    // A restart before signing in is no reason to forget what the account has either.
    expect(mergeLessons({ ...guest, restarts: 5 }, account)).toMatchObject({ restarts: 2, steps: ['one', 'two'] });
    expect(mergeLessons(guest, { ...guest, restarts: 1, steps: ['two'] })).toMatchObject({ restarts: 1, steps: ['two'], guest: true });
    expect(startedOver(guest)).not.toHaveProperty('guest');
  });
});

describe('without an account', () => {
  it('keeps everything here, and asks the server for nothing but who is there', async () => {
    const tab = await browser.open();
    step(tab, 'one');
    answer(tab, 'a#1');
    await tab.checkSession();
    await tab.flush();
    expect(browser.asked.map((a) => a.path)).toEqual(['/api/auth/get-session']);
    const next = await browser.open();
    expect(next.read('lesson', 'a')!.data.steps).toEqual(['one']);
  });

  it('finishes a lesson whose steps were done in two tabs', async () => {
    const [left, right] = [await browser.open(), await browser.open()];
    step(left, 'one');
    step(right, 'two');
    expect(step(left, 'three').finished).not.toBeNull();
  });

  it('tells a page once about everything that happened together', async () => {
    const tab = await browser.open();
    const heard = vi.fn();
    tab.watch('lesson', heard);
    step(tab, 'one');
    step(tab, 'two');
    await settle();
    expect(heard).toHaveBeenCalledOnce();
  });

  it.each(['full', 'blocked'] as const)('goes on working when storage is %s, and says that nothing is kept', async (storage) => {
    browser.state.storage = storage;
    const tab = await browser.open();
    // Before anyone has done something they could lose.
    expect(tab.isKept()).toBe(false);
    step(tab, 'one');
    expect(step(tab, 'two').steps).toEqual(['one', 'two']);
    expect(tab.isKept()).toBe(false);
  });

  it('keeps things when there is room, and leaves nothing behind from trying', async () => {
    const tab = await browser.open();
    expect(tab.isKept()).toBe(true);
    expect(tab.storedKeys()).toEqual([]);
  });

  it('shows what another tab has got in, when this one could not write', async () => {
    const tab = await browser.open();
    step(tab, 'one');
    browser.state.storage = 'full';
    step(tab, 'two');
    expect(tab.read('lesson', 'a')!.data.steps).toEqual(['one', 'two']);
    browser.state.storage = 'fine';
    const other = await browser.open();
    step(other, 'three');
    expect(tab.read('lesson', 'a')!.data.steps).toEqual(['one', 'three']);
  });

  it('writes down what did not fit as soon as there is room again', async () => {
    const tab = await browser.open();
    browser.state.storage = 'full';
    step(tab, 'one');
    tab.write('code', 'x', 'a program');
    expect(tab.isKept()).toBe(false);
    browser.state.storage = 'fine';
    answer(tab, 'a#1');
    expect(tab.isKept()).toBe(true);
    const next = await browser.open();
    expect(next.read('lesson', 'a')!.data.steps).toEqual(['one']);
    expect(next.read('code', 'x')!.data).toBe('a program');
  });

  it('does not fill the browser with answers', async () => {
    const tab = await browser.open();
    for (let i = 0; i < 510; i++) {
      vi.setSystemTime(Date.now() + 1);
      answer(tab, `a#${i}`);
    }
    const kept = tab.items('answer').map((a) => a.data.step_id);
    expect(kept).toHaveLength(500);
    expect(kept).not.toContain('a#9');
    expect(kept).toContain('a#509');
  });
});

describe('signing in', () => {
  it('takes along what was done before', async () => {
    const tab = await browser.open();
    step(tab, 'one');
    answer(tab, 'a#1');
    tab.write('placement', 'ml-math', quiz('m5'));
    server.lessons.a = { ...newRecord(1), steps: ['two'] };
    server.user = 'ada';
    await tab.checkSession();
    expect(await tab.flush()).toBe(true);
    expect(server.lessons.a.steps).toEqual(['one', 'two']);
    expect([...server.answers.values()]).toMatchObject([{ step_id: 'a#1' }]);
    expect(server.placement).toMatchObject({ entry_module: 'm5' });
    expect(tab.items('answer')).toEqual([]);
  });

  it('adds what was done before to a lesson that the account has started over', async () => {
    const tab = await browser.open();
    step(tab, 'one');
    server.lessons.a = { ...newRecord(1), finished: 2, restarts: 1, steps: ['two'] };
    server.user = 'ada';
    await tab.checkSession();
    expect(await tab.flush()).toBe(true);
    expect(server.lessons.a).toMatchObject({ restarts: 1, steps: ['one', 'two'] });
    await tab.restore();
    expect(tab.read('lesson', 'a')).toMatchObject({ sent: true, data: { restarts: 1, steps: ['one', 'two'] } });
    expect(tab.read('lesson', 'a')!.data).not.toHaveProperty('guest');
  });

  it('leaves a program that they have there alone, and keeps the one from before it too', async () => {
    const ada = await signedIn('ada');
    ada.write('code', 'x', 'a long program');
    server.user = null;
    ada.signedOut();
    const tab = await browser.open();
    tab.write('code', 'x', 'd');
    tab.write('code', 'y', 'another');
    server.user = 'ada';
    await tab.checkSession();
    expect(tab.read('code', 'x')!.data).toBe('a long program');
    expect(tab.read('code', 'y')!.data).toBe('another');
    server.user = null;
    tab.signedOut();
    expect(tab.read('code', 'x')!.data).toBe('d');
  });

  it('keeps the newest quiz, and sends nothing back that came from there', async () => {
    server.placement = { entry_module: 'm9', taken_at: '2026-06-01T11:00:00Z' };
    const tab = await signedIn('ada');
    await tab.restore();
    tab.write('placement', 'ml-math', quiz('m1'));
    // As if it had been taken before signing in, in another tab.
    browser.disk.set('tinker:work:nobody:placement:ml-math', JSON.stringify({ data: quiz('m5', '2026-05-01T10:00:00Z'), sent: false }));
    tab.receive('ada', {}, { 'ml-math': server.placement });
    await tab.checkSession();
    expect(tab.read('placement', 'ml-math')!.data.entry_module).toBe('m9');
    expect(tab.unsent('placement')).toEqual([]);
    expect([...browser.disk.keys()].filter((k) => k.includes('nobody'))).toEqual([]);
  });

  // The page can close before any of it has arrived.
  it('takes nothing off the disk that a full browser has no room for', async () => {
    const tab = await browser.open();
    step(tab, 'one');
    browser.state.storage = 'full';
    server.user = 'ada';
    server.meanwhile = ({ path }) => void (server.down = path !== '/api/auth/get-session');
    await tab.checkSession();
    expect(await tab.flush()).toBe(false);
    [browser.state.storage, server.down, server.meanwhile] = ['fine', false, undefined];
    const next = await browser.open();
    await next.checkSession();
    await next.flush();
    expect(server.lessons.a.steps).toEqual(['one']);
  });

  it('is not undone by a connection that is gone', async () => {
    await signedIn('ada');
    server.down = true;
    const tab = await browser.open();
    const heard = vi.fn();
    tab.onSession(heard);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(heard).not.toHaveBeenCalled();
    expect(browser.classes.has('signed-in')).toBe(true);
    server.down = false;
    browser.online();
    await settle();
    expect(heard).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'ada' }));
  });

  it('reaches the other tabs', async () => {
    const tab = await browser.open();
    await tab.checkSession();
    const heard = vi.fn();
    tab.onSession(heard);
    await signedIn('ada');
    await settle();
    expect(heard.mock.calls.map(([user]) => user?.id)).toEqual([undefined, 'ada']);
  });

  it('believes the newest answer when an older question is answered late', async () => {
    const tab = await browser.open();
    let release = () => {};
    server.meanwhile = () => new Promise<void>((go) => (release = go));
    // Asked while nobody was signed in, and stuck on the way.
    const slow = tab.checkSession();
    server.meanwhile = undefined;
    server.user = 'ada';
    expect(await tab.checkSession()).toMatchObject({ id: 'ada' });
    server.user = null;
    release();
    expect(await slow).toMatchObject({ id: 'ada' });
  });
});

describe('with an account', () => {
  it('shows what this browser knows first, and what the account knows as soon as it answers', async () => {
    const tab = await signedIn('ada');
    step(tab, 'one');
    server.lessons.b = { ...newRecord(5), finished: 7 };
    const shown: string[][] = [];
    tab.showProgress(({ lessons }) => shown.push([...lessons.keys()].sort()));
    await settle();
    expect(shown[0]).toEqual(['a']);
    expect(shown.at(-1)).toEqual(['a', 'b']);
  });

  it('asks again for what the account knows when the connection comes back', async () => {
    const tab = await signedIn('ada');
    server.lessons.b = newRecord(5);
    server.down = true;
    tab.showProgress(() => {});
    await settle();
    expect(tab.items('lesson')).toEqual([]);
    server.down = false;
    browser.online();
    await settle();
    expect(tab.items('lesson').map((l) => l.id)).toEqual(['b']);
  });

  it('sends what did not arrive when the connection is back, once each', async () => {
    const tab = await signedIn('ada');
    server.down = true;
    step(tab, 'one');
    answer(tab, 'a#1');
    expect(await tab.flush()).toBe(false);
    server.down = false;
    browser.online();
    await settle();
    expect(server.lessons.a.steps).toEqual(['one']);
    expect(server.answers.size).toBe(1);
    expect(tab.unsent('lesson')).toEqual([]);
  });

  it('counts an answer once when the reply got lost, and when two tabs send it', async () => {
    const [left, right] = [await signedIn('ada'), await signedIn('ada')];
    answer(left, 'a#1');
    await Promise.all([left.flush(), right.flush()]);
    expect(server.answers.size).toBe(1);
  });

  it('sends answers in the order they were given', async () => {
    const tab = await signedIn('ada');
    for (const id of ['z', 'a', 'm']) {
      vi.setSystemTime(Date.now() + 1000);
      answer(tab, id);
    }
    await tab.flush();
    expect([...server.answers.values()].map((a) => a.step_id)).toEqual(['z', 'a', 'm']);
  });

  it('does not lose a step that is done while the last one is on its way', async () => {
    const tab = await signedIn('ada');
    step(tab, 'one');
    server.meanwhile = ({ path }) => {
      if (path !== '/api/progress') return;
      server.meanwhile = undefined;
      step(tab, 'two');
    };
    await tab.flush();
    expect(tab.unsent('lesson')).toHaveLength(1);
    await tab.flush();
    expect(server.lessons.a.steps).toEqual(['one', 'two']);
  });

  it('goes round again when it is asked to send while it is sending', async () => {
    const tab = await signedIn('ada');
    step(tab, 'one');
    server.meanwhile = ({ path }) => {
      if (path !== '/api/progress') return;
      server.meanwhile = undefined;
      step(tab, 'two');
      void tab.flush();
    };
    await tab.flush();
    expect(server.lessons.a.steps).toEqual(['one', 'two']);
  });

  it('brings back what the account knows after signing out and in again on the same page', async () => {
    const tab = await signedIn('ada');
    server.lessons = { a: newRecord(1) };
    tab.showProgress(() => {});
    await settle();
    for (const user of [null, 'ada']) {
      server.user = user;
      await tab.checkSession();
      await settle();
    }
    expect(tab.items('lesson').map((l) => l.id)).toEqual(['a']);
  });

  it("says how long ago an answer was given, because a device's clock can be wrong", async () => {
    const tab = await signedIn('ada');
    server.down = true;
    answer(tab, 'a#1');
    await tab.flush();
    server.down = false;
    vi.setSystemTime(Date.now() + 90_000);
    await tab.flush();
    // Someone has put the clock right in the meantime.
    answer(tab, 'a#2');
    vi.setSystemTime(Date.now() - 3_600_000);
    await tab.flush();
    expect([...server.answers.values()].map((a) => a.ago)).toEqual([90_000, 0]);
  });

  it('keeps a retaken quiz when the older result arrives late', async () => {
    const tab = await signedIn('ada');
    tab.write('placement', 'ml-math', { entry_module: 'm9', taken_at: '2026-06-01T11:00:00Z' });
    tab.receive('ada', {}, { 'ml-math': { entry_module: 'm1', taken_at: '2026-05-01T11:00:00Z' } });
    expect(tab.read('placement', 'ml-math')!.data.entry_module).toBe('m9');
    tab.receive('ada', {}, { 'ml-math': { entry_module: 'm12', taken_at: '2026-06-02T11:00:00Z' } });
    expect(tab.read('placement', 'ml-math')!.data.entry_module).toBe('m12');
  });

  it('holds on to what the server cannot read, and sends the rest', async () => {
    const tab = await signedIn('ada');
    step(tab, 'one', tab.lessonPage('a'));
    step(tab, 'one', tab.lessonPage('b'));
    server.misread = ['a'];
    server.refuse = ({ path, body }) => (path === '/api/steps/answer' && body.step_id === 'a#1' ? 400 : undefined);
    answer(tab, 'a#1');
    vi.setSystemTime(Date.now() + 1);
    answer(tab, 'a#2');
    // Trying again in a minute wouldn't change anything.
    expect(await tab.flush()).toBe(true);
    expect(tab.unsent('lesson').map((l) => l.id)).toEqual(['a']);
    expect(tab.unsent('answer').map((a) => a.data.step_id)).toEqual(['a#1']);
    expect(Object.keys(server.lessons)).toEqual(['b']);
    // The page after an update speaks the same language again.
    [server.misread, server.refuse] = [[], undefined];
    const next = await signedIn('ada');
    await next.flush();
    expect(next.hasUnsent()).toBe(false);
    expect(server.answers.size).toBe(2);
  });

  it("takes the account's word for when a lesson was finished, once the account has it", async () => {
    const tab = await signedIn('ada');
    // The clock here is a year ahead.
    const real = Date.now();
    vi.setSystemTime(real + 365 * 86_400_000);
    for (const name of NAMES) step(tab, name);
    await tab.flush();
    server.lessons.a = { ...server.lessons.a, firstSeen: real, lastSeen: real, finished: real };
    await tab.restore();
    expect(tab.read('lesson', 'a')).toMatchObject({ sent: true, data: { firstSeen: real, lastSeen: real, finished: real } });
  });

  it('keeps a step that is done while the account is being asked', async () => {
    const tab = await signedIn('ada');
    step(tab, 'one');
    await tab.flush();
    server.meanwhile = ({ path }) => {
      if (path !== '/api/me/state') return;
      server.meanwhile = undefined;
      step(tab, 'two');
    };
    await tab.restore();
    expect(tab.read('lesson', 'a')).toMatchObject({ sent: false, data: { steps: ['one', 'two'] } });
  });

  it('works in a browser that stores nothing', async () => {
    browser.state.storage = 'blocked';
    const tab = await signedIn('ada');
    step(tab, 'one');
    answer(tab, 'a#1');
    expect(await tab.flush()).toBe(true);
    expect(server.lessons.a.steps).toEqual(['one']);
  });
});

describe('signing out', () => {
  it('leaves nothing for the next person, and keeps what has not arrived for its owner', async () => {
    const tab = await signedIn('ada');
    step(tab, 'one');
    await tab.flush();
    server.down = true;
    answer(tab, 'a#1');
    expect(await tab.flush()).toBe(false);
    server.down = false;
    server.user = null;
    tab.signedOut();

    const bob = await signedIn('bob');
    await bob.flush();
    expect(bob.items('lesson')).toEqual([]);
    expect(server.answers.size).toBe(0);
    expect((await signedIn('ada')).unsent('answer')).toHaveLength(1);
  });

  it('keeps nothing that arrives from the account after that', async () => {
    const tab = await signedIn('ada');
    server.user = null;
    tab.signedOut();
    tab.receive('ada', { a: newRecord(1) }, { 'ml-math': { entry_module: 'm5', taken_at: '2026-06-01T10:00:00Z' } });
    tab.noteArrived('ada', 'a', 'from the phone', 'v1');
    expect([...browser.disk.keys()]).toEqual([]);
  });

  it('keeps nothing that reaches the account after that', async () => {
    const tab = await signedIn('ada');
    step(tab, 'one');
    tab.typeNote('ada', 'a', 'typed here');
    const [lesson, note] = [tab.unsent('lesson')[0], tab.unsent('note')[0]];
    server.user = null;
    tab.signedOut();
    expect([...browser.disk.keys()]).toHaveLength(2);
    tab.markSent(lesson);
    tab.noteSaved(note, 'v1');
    expect([...browser.disk.keys()]).toEqual([]);
  });

  // The session ended on another device, and this browser finds out on its own.
  it('clears up after a session that ended elsewhere', async () => {
    const tab = await signedIn('ada');
    step(tab, 'one');
    await tab.flush();
    server.user = null;
    const next = await browser.open();
    await next.checkSession();
    expect(next.items('lesson')).toEqual([]);
    expect([...browser.disk.keys()]).toEqual([]);
  });

  it('never puts work into the account of whoever signed in since', async () => {
    const tab = await signedIn('ada');
    server.user = 'bob';
    server.lessons.b = newRecord(5);
    step(tab, 'one');
    answer(tab, 'a#1');
    expect(await tab.flush()).toBe(false);
    await settle();
    expect(server.lessons).toEqual({ b: newRecord(5) });
    expect(server.answers.size).toBe(0);
    expect(await tab.getSessionUser()).toMatchObject({ id: 'bob' });
    // Bob sees Bob's, and Ada's is still there for Ada.
    expect(tab.items('lesson')).toEqual([]);
    const ada = await signedIn('ada');
    expect(await ada.flush()).toBe(true);
    expect(server.answers.size).toBe(1);
  });

  it('shows the next person their own progress on a page that stayed open', async () => {
    const tab = await signedIn('ada');
    server.lessons = { a: newRecord(1) };
    tab.showProgress(() => {});
    await settle();
    [server.user, server.lessons] = ['bob', { b: newRecord(2) }];
    await tab.checkSession();
    await settle();
    expect(tab.items('lesson').map((l) => l.id)).toEqual(['b']);
  });

  it('writes nothing of theirs down for the next person on a page that stayed open', async () => {
    const tab = await signedIn('ada');
    const page = tab.lessonPage('a');
    for (const name of NAMES) step(tab, name, page);
    await tab.flush();
    [server.user, server.lessons] = [null, {}];
    await tab.checkSession();
    expect(page.now()).toBeNull();
    // Whoever is there now goes on with the lesson, and then signs in.
    step(tab, 'two', page);
    server.user = 'bob';
    await tab.checkSession();
    await tab.flush();
    expect(server.lessons.a).toMatchObject({ finished: null, steps: ['two'] });
  });

  it('goes for a page whose tab has not heard yet', async () => {
    const tab = await signedIn('ada');
    const page = tab.lessonPage('a');
    step(tab, 'one', page);
    browser.disk.set('tinker:signed-in', 'bob');
    step(tab, 'two', page);
    expect(tab.read('lesson', 'a', 'bob')!.data.steps).toEqual(['two']);
    expect(tab.read('lesson', 'a', 'ada')!.data.steps).toEqual(['one']);
  });

  it('sends what the next person does right away, even while the last one\'s is on its way', async () => {
    const tab = await signedIn('ada');
    step(tab, 'one');
    server.meanwhile = async ({ path }) => {
      if (path !== '/api/progress') return;
      [server.meanwhile, server.user] = [undefined, 'bob'];
      await tab.checkSession();
      step(tab, 'two');
      void tab.flush();
    };
    await tab.flush();
    await settle();
    expect(server.lessons.a.steps).toEqual(['two']);
    expect(tab.unsent('lesson')).toEqual([]);
  });

  // The page is about to leave. One that reloads itself for the next person would get in the way.
  it('is quiet on the page that asked for it, and heard in the other tabs', async () => {
    const [tab, other] = [await signedIn('ada'), await signedIn('ada')];
    const [here, there] = [vi.fn(), vi.fn()];
    tab.onSession(here);
    other.onSession(there);
    server.user = null;
    tab.signedOut();
    await settle();
    expect(here).toHaveBeenCalledTimes(1);
    expect(there).toHaveBeenLastCalledWith(null);
  });

  it('takes everything along when the account is deleted', async () => {
    const tab = await signedIn('ada');
    step(tab, 'one');
    answer(tab, 'a#1');
    tab.signedOut('ada');
    expect([...browser.disk.keys()]).toEqual([]);
  });
});

describe('notes', () => {
  const words = (tab: Tab) => tab.read('note', 'a')?.data.text;

  it('are safe here from the first letter, and in the account after that', async () => {
    const tab = await signedIn('ada');
    tab.typeNote('ada', 'a', 'Slope is');
    expect(tab.unsent('note')).toHaveLength(1);
    expect(await tab.flush()).toBe(true);
    expect(server.note!.body).toBe('Slope is');
    expect(tab.unsent('note')).toEqual([]);
  });

  it('keep the last words when more is typed during a save, or taken back', async () => {
    const tab = await signedIn('ada');
    tab.typeNote('ada', 'a', 'one');
    server.meanwhile = ({ method }) => {
      if (method !== 'PUT') return;
      server.meanwhile = undefined;
      tab.typeNote('ada', 'a', 'one two');
    };
    await tab.flush();
    expect(server.note!.body).toBe('one two');
    server.meanwhile = ({ method }) => {
      if (method !== 'PUT') return;
      server.meanwhile = undefined;
      tab.typeNote('ada', 'a', 'one two');
    };
    tab.typeNote('ada', 'a', 'one two three');
    await tab.flush();
    expect(server.note!.body).toBe('one two');
    expect(words(tab)).toBe('one two');
  });

  // Somebody has signed in in another tab, and this one hasn't heard.
  it('stay with the person who wrote them', async () => {
    const tab = await signedIn('ada');
    browser.disk.set('tinker:signed-in', 'bob');
    tab.typeNote('ada', 'a', 'typed by Ada');
    expect(tab.read('note', 'a')).toBeNull();
    expect(tab.read('note', 'a', 'ada')!.data.text).toBe('typed by Ada');
  });

  it('go when their lesson has left the course', async () => {
    const tab = await signedIn('ada');
    server.gone = ['a'];
    tab.typeNote('ada', 'a', 'about a lesson that is gone');
    expect(await tab.flush()).toBe(true);
    expect(tab.hasUnsent()).toBe(false);
  });

  it('put both versions together when another device has changed them', async () => {
    const tab = await signedIn('ada');
    tab.typeNote('ada', 'a', 'shared');
    await tab.flush();
    server.note = { body: 'shared\nfrom the phone', updatedAt: 'v7' };
    tab.typeNote('ada', 'a', 'shared\nfrom the laptop');
    expect(await tab.flush()).toBe(true);
    expect(server.note!.body).toBe('shared\nfrom the phone\nfrom the laptop');
    expect(words(tab)).toBe(server.note!.body);
  });

  it('show what another device wrote, with what was typed here on top', async () => {
    const tab = await signedIn('ada');
    tab.noteArrived('ada', 'a', 'from the phone', 'v1');
    expect(words(tab)).toBe('from the phone');
    expect(tab.unsent('note')).toEqual([]);
    tab.typeNote('ada', 'a', 'from the phone\nand here');
    tab.noteArrived('ada', 'a', 'from the phone!', 'v2');
    expect(words(tab)).toBe('from the phone!\nand here');
    // An empty one that nobody has written yet changes nothing.
    tab.noteArrived('ada', 'b', '', null);
    expect(tab.unsent('note').map((n) => n.id)).toEqual(['a']);
  });

  it('is not undone by an answer that left before the last save', async () => {
    const tab = await signedIn('ada');
    server.note = { body: 'one', updatedAt: 'v1' };
    tab.noteArrived('ada', 'a', 'one', 'v1');
    tab.typeNote('ada', 'a', 'one two');
    await tab.flush();
    for (const [body, version] of [['one', 'v1'], ['', null]] as const) {
      tab.noteArrived('ada', 'a', body, version);
      expect(words(tab)).toBe('one two');
      expect(tab.unsent('note')).toEqual([]);
    }
  });
});

describe('the takeaway of a module', () => {
  it('waits for a connection like everything else', async () => {
    const tab = await signedIn('ada');
    server.down = true;
    tab.write('idea', 'm1', { text: 'Do the same to both sides.', written_at: Date.now() });
    expect(await tab.flush()).toBe(false);
    server.down = false;
    browser.online();
    await settle();
    expect(server.keyIdea.text).toBe('Do the same to both sides.');
    expect(tab.unsent('idea')).toEqual([]);
  });

  it('is the newest one, also when an older one arrives late', async () => {
    const tab = await signedIn('ada');
    tab.write('idea', 'm1', { text: 'From the train.', written_at: Date.now() - 60_000 });
    server.keyIdea = { text: 'From the laptop.', written_at: Date.now() - 10_000 };
    expect(await tab.flush()).toBe(true);
    expect(server.keyIdea.text).toBe('From the laptop.');
    expect(tab.read('idea', 'm1')).toMatchObject({ sent: true, data: { text: 'From the laptop.' } });
  });

  it('keeps one that is written while an older one is on its way', async () => {
    const tab = await signedIn('ada');
    tab.write('idea', 'm1', { text: 'First.', written_at: Date.now() });
    server.keyIdea = { text: 'From the laptop.', written_at: Date.now() + 1 };
    server.meanwhile = () => {
      server.meanwhile = undefined;
      vi.setSystemTime(Date.now() + 1000);
      tab.write('idea', 'm1', { text: 'Second.', written_at: Date.now() });
    };
    await tab.flush();
    expect(tab.read('idea', 'm1')!.data.text).toBe('Second.');
    await tab.flush();
    expect(server.keyIdea.text).toBe('Second.');
  });
});

describe('what the site kept until December 2026', () => {
  const row = (slug: string, extra = {}) => ({ lesson_slug: slug, course_slug: 'ml-math', module_slug: 'm1', first_seen_at: '2026-05-01T10:00:00.000Z', last_seen_at: '2026-05-02T10:00:00.000Z', view_count: 3, ...extra });
  const seed = (user_id: string, step_id: string) => ({ step_id, lesson_slug: 'a', module_slug: 'm1', answer: '3', is_correct: true, rating: 'good', user_id, queued_at: 1_780_000_000_000, attempts: 1 });

  it('comes along, and the old keys go', async () => {
    browser.disk.set('tinker:progress:v1', JSON.stringify([row('a'), row('b'), null, row('c', { last_seen_at: 'soon' })]));
    browser.disk.set('tinker:lesson:a:completed', '1');
    browser.disk.set('tinker:lesson:a:unlocked', '4');
    browser.disk.set('tinker:xp', '120');
    browser.disk.set('tinker:sound-muted', '1');
    const strands = [{ level: 1, strand: 'Pre-algebra', status: 'passed' }, { level: 2, strand: 'Algebra', status: 'start' }];
    browser.disk.set('tinker:placement', JSON.stringify({ course_slug: 'ml-math', entry_module: 'm5-calculus', entry_level: 2, items_answered: 5, strands, frontier: { lo: 1, hi: 2 }, taken_at: '2026-05-03T10:00:00.000Z' }));
    browser.disk.set('tinker:fsrs-seed-retry:v1', JSON.stringify([seed('ada', 'a#1'), seed('bob', 'a#2'), { step_id: 'a#3' }]));
    const tab = await signedIn('ada');
    await tab.flush();
    const [first, last] = [Date.parse('2026-05-01T10:00:00Z'), Date.parse('2026-05-02T10:00:00Z')];
    expect(server.lessons).toEqual({
      a: { firstSeen: first, lastSeen: last, finished: last, restarts: 0, steps: [] },
      b: { firstSeen: first, lastSeen: last, finished: null, restarts: 0, steps: [] },
    });
    expect(server.placement).toMatchObject({ entry_module: 'm5-calculus' });
    expect([...server.answers.values()]).toMatchObject([{ step_id: 'a#1' }]);
    expect([...browser.disk.keys()].filter((k) => !k.startsWith('tinker:work:')).sort()).toEqual(['tinker:signed-in', 'tinker:sound-muted']);
  });

  // These belong to whoever was signed in here last, and nobody can tell who that was.
  it('gives nobody a lesson that only has a flag', async () => {
    browser.disk.set('tinker:lesson:a:completed', '1');
    expect((await browser.open()).items('lesson')).toEqual([]);
    expect(browser.disk.size).toBe(0);
  });

  it('stays where it is while the browser is full', async () => {
    browser.disk.set('tinker:progress:v1', JSON.stringify([row('a')]));
    browser.state.storage = 'full';
    expect((await browser.open()).items('lesson')).toHaveLength(1);
    expect(browser.disk.has('tinker:progress:v1')).toBe(true);
  });

  it('survives junk', async () => {
    browser.disk.set('tinker:progress:v1', '{"not":"a list"}');
    browser.disk.set('tinker:placement', '7');
    browser.disk.set('tinker:fsrs-seed-retry:v1', 'oops');
    browser.disk.set('tinker:work:nobody:lesson:a', 'oops');
    expect((await browser.open()).items('lesson')).toEqual([]);
  });
});

describe('nextLesson', () => {
  const course = [
    { slug: 'a', module: 'm1', steps: 3 },
    { slug: 'b', module: 'm1', steps: 3 },
    { slug: 'c', module: 'm2', steps: 3 },
    { slug: 'd', module: 'm2', steps: 3 },
  ];
  /** Opened, and nothing done in it unless it is finished. */
  const at = (lastSeen: number, finished = false): LessonRecord => ({ ...newRecord(lastSeen), finished: finished ? lastSeen : null });
  const half = (lastSeen: number): LessonRecord => ({ ...at(lastSeen), steps: ['one'] });
  const quiz = (time: number) => ({ entry_module: 'm2', taken_at: new Date(time).toISOString() });
  it.each<[string, Record<string, LessonRecord>, ReturnType<typeof quiz> | null, string | null]>([
    ['nothing for somebody new', {}, null, null],
    ['the one they were in', { a: at(1, true), b: half(5) }, null, 'b'],
    ['one they have only opened, when no other is half done', { a: at(1, true), c: at(5) }, null, 'c'],
    ['the one that is half done, whatever they have looked at since', { b: half(1), a: at(5), d: at(6) }, null, 'b'],
    ['the newest one, when several are half done', { a: half(1), c: half(5) }, null, 'c'],
    ['a finished one that they are doing again', { a: { ...half(5), finished: 1, restarts: 1 } }, null, 'a'],
    ['the one after a finished one that they have done again', { a: { ...at(5, true), restarts: 1, steps: ['one', 'two', 'three'] } }, null, 'b'],
    ['the one after a finished one', { a: at(1), b: at(5, true) }, null, 'c'],
    ['an earlier one when nothing is left after it', { b: at(1), d: at(5, true) }, null, 'a'],
    ['nothing when everything is finished', { a: at(1, true), b: at(1, true), c: at(1, true), d: at(1, true) }, null, null],
    ['where the quiz put them', {}, quiz(3), 'c'],
    ['where a newer quiz put them', { a: at(1) }, quiz(3), 'c'],
    ['the lesson they worked on after the quiz', { a: half(9) }, quiz(3), 'a'],
    ['where the quiz put them, whatever they have looked at since', { a: at(9) }, quiz(3), 'c'],
    ['a module that is gone', {}, { ...quiz(3), entry_module: 'm99' }, null],
  ])('gives %s', async (_name, lessons, placement, expected) => {
    const { nextLesson } = await browser.open();
    expect(nextLesson(course, { lessons: new Map(Object.entries(lessons)), placement })).toBe(expected);
  });
});
