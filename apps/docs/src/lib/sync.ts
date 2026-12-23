/** Carries what work.ts has written down to the learner's account, and brings back what the account knows. */
import { anotherChance } from './another-chance';
import { checkSession, getSessionUser } from './auth-state';
import { ACCOUNT_HEADER, COURSE } from './course-id';
import type { LessonRecord } from './lesson-record';
import { drop, ideaArrived, markSent, noteArrived, noteSaved, receive, settled, unsent, type Placement } from './work';

const TRY_AGAIN_MS = 60_000;
/** Browsers refuse to finish more than 64 KB for a page that has closed, and that is for everything together. */
const MOST_AFTER_CLOSING = 15_000;
const LESSONS_AT_ONCE = 25;

interface Reply {
  /** 0 when no answer came back. */
  status: number;
  said: unknown;
}

/** A request about somebody's account. The server refuses it if somebody else is signed in by now. */
export async function ask(user: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: object): Promise<Reply> {
  const text = body && JSON.stringify(body);
  try {
    const res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json', [ACCOUNT_HEADER]: user },
      body: text,
      keepalive: !!text && new Blob([text]).size < MOST_AFTER_CLOSING,
    });
    if (res.status === 401 || res.status === 412) void checkSession();
    // Our server always speaks JSON. Anything else is a broken connection, or somebody in between.
    return { status: res.status, said: res.status === 204 ? null : await res.json() };
  } catch {
    return { status: 0, said: null };
  }
}
/** Nothing was wrong with what we sent, so the same thing can work later. */
const isLater = (status: number) => status === 0 || status >= 500 || [401, 403, 408, 412, 425, 429].includes(status);
/** It can't read what we sent, because one of us is from another version of the site. Then it stays here until they agree. */
const isMisread = (status: number) => status === 400 || status === 413;

/** Each of these sends all there is of one kind, and says whether there is any point in trying again soon. */
const senders = {
  async lesson(user: string): Promise<boolean> {
    const all = unsent('lesson', user);
    for (let i = 0; i < all.length; i += LESSONS_AT_ONCE) {
      const some = all.slice(i, i + LESSONS_AT_ONCE);
      const { status, said } = await ask(user, 'POST', '/api/progress', { lessons: some.map(({ id, data }) => ({ slug: id, ...data })) });
      if (status !== 200) return false;
      const { misread } = said as { misread: string[] };
      some.filter((item) => !misread.includes(item.id)).forEach(markSent);
    }
    return true;
  },
  async answer(user: string): Promise<boolean> {
    for (const item of unsent('answer', user).sort((a, b) => a.data.answered_at - b.data.answered_at)) {
      const { answered_at, ...answer } = item.data;
      // How long ago, and not when. The clock here can be an hour off, and then so is the day it comes back.
      const { status } = await ask(user, 'POST', '/api/steps/answer', { id: item.id, ...answer, ago: Math.max(0, Date.now() - answered_at) });
      if (isLater(status)) return false;
      // Otherwise it is there, or the question has left the course.
      if (!isMisread(status)) drop(item);
    }
    return true;
  },
  async placement(user: string): Promise<boolean> {
    for (const item of unsent('placement', user)) {
      const { status } = await ask(user, 'POST', '/api/placement', item.data);
      if (isLater(status)) return false;
      if (!isMisread(status)) markSent(item);
    }
    return true;
  },
  async idea(user: string): Promise<boolean> {
    for (const item of unsent('idea', user)) {
      const { text, written_at } = item.data;
      const { status, said } = await ask(user, 'PUT', `/api/modules/${encodeURIComponent(item.id)}/key-idea`, { text, ago: Math.max(0, Date.now() - written_at) });
      if (isLater(status)) return false;
      const theirs = said as { text: string; updatedAt: string };
      if (status === 200 && theirs.text !== text && unsent('idea', user).some((i) => i.raw === item.raw)) ideaArrived(user, item.id, theirs.text, theirs.updatedAt);
      else if (status === 200) markSent(item);
      // The module has left the course.
      else if (!isMisread(status)) drop(item);
    }
    return true;
  },
  async note(user: string): Promise<boolean> {
    let all = true;
    for (const item of unsent('note', user)) {
      const { status, said } = await ask(user, 'PUT', `/api/notes/${encodeURIComponent(item.id)}`, { body: item.data.text, based_on: item.data.based_on });
      const { body, updatedAt } = (said ?? {}) as { body: string; updatedAt: string };
      if (status === 200) noteSaved(item, updatedAt);
      // Another device got there first. Both versions go together, and then that goes.
      else if (status === 409) noteArrived(user, item.id, body, updatedAt);
      // The lesson has left the course.
      else if (status === 404) drop(item);
      else all = false;
    }
    return all && (unsent('note', user).length === 0 || (await senders.note(user)));
  },
};

/** One at a time, and once more if somebody asks while it runs. That can be somebody else. */
function inTurn(send: (user: string) => Promise<boolean>): (user: string) => Promise<boolean> {
  let running: Promise<boolean> | null = null;
  let next: string | null = null;
  return (user) => {
    next = user;
    return (running ??= (async () => {
      let all = true;
      while (next !== null) {
        const now = next;
        next = null;
        all = await send(now);
      }
      return all;
    })().finally(() => (running = null)));
  };
}
const lanes = Object.values(senders).map(inTurn);

let waiting = false;
/** Sends everything there is, and keeps trying. Says whether it has all arrived. */
export async function flush(): Promise<boolean> {
  const user = await getSessionUser();
  if (!user) return false;
  const arrived = await Promise.all(lanes.map((send) => send(user.id)));
  if (arrived.every(Boolean)) return true;
  if (!waiting) {
    waiting = true;
    void anotherChance(TRY_AGAIN_MS).then(() => {
      waiting = false;
      void flush();
    });
  }
  return false;
}

interface AccountState {
  lessons: Record<string, LessonRecord>;
  placement: Placement | null;
}
let restored: { user: string; done: Promise<void> } | null = null;
/** Brings the account's lessons and placement into this browser, once for everybody who signs in while the page is open. */
export async function restore(): Promise<void> {
  const user = await getSessionUser();
  if (!user) return void (restored = null);
  const run = async () => {
    for (;;) {
      const had = settled(user.id);
      const { status, said } = await ask(user.id, 'GET', '/api/me/state');
      if (status === 200) {
        const { lessons, placement } = said as AccountState;
        return receive(user.id, lessons, placement ? { [COURSE]: placement } : {}, had);
      }
      if (!isLater(status) || status === 401 || status === 412) return;
      await anotherChance(TRY_AGAIN_MS);
    }
  };
  if (restored?.user !== user.id) restored = { user: user.id, done: run() };
  await restored.done;
}
