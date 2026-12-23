/**
 * What a learner has done: lessons, answers, the quiz, notes. It is written down in
 * this browser first and goes to their account second (lib/sync.ts sends it), so
 * nothing waits for the network, and nothing is lost when there isn't any.
 *
 * Every piece has a key of its own, so two tabs don't write over each other. The key
 * says whose it is. Before anybody signs in that is nobody, and then it's theirs.
 */
import { mergeLessons, newRecord, type LessonRecord } from './lesson-record';
import { mergeText } from './merge-text';
import { forgetOldWork, readOldWork } from './old-work';
import { isKept, parseStored, readStored, store, storedKeys } from './storage';
import { LS_KEY } from './storage-keys';

export type Rating = 'again' | 'hard' | 'good' | 'easy';
export interface Answer {
  step_id: string;
  /** What was typed, or the picked positions ("1,3"). Empty if they asked to see it. */
  answer: string;
  rating: Rating;
  /** In ms, by this device's clock. */
  answered_at: number;
  /** On the review page, not in a lesson. */
  review: boolean;
}
/** The one thing somebody wants to remember from a module. */
export interface Idea {
  /** Empty if they took it back. */
  text: string;
  /** In ms, by this device's clock. The newest one counts, on whichever device they wrote it. */
  written_at: number;
}
/** Where the quiz put somebody. The rest of it is only for the server. */
export interface Placement {
  entry_module: string;
  taken_at: string;
  [more: string]: unknown;
}
export interface Note {
  text: string;
  /** The words that are in the account, as far as this browser knows. */
  base: string;
  /** Which version those are. Null if there is none yet. */
  based_on: string | null;
}
export interface Work {
  /** By lesson. Stays here, so the next page can show it before the account has answered. */
  lesson: LessonRecord;
  /** By a random id, so that sending one twice counts once. */
  answer: Answer;
  /** By course. */
  placement: Placement;
  /** By lesson. */
  note: Note;
  /** By module. */
  idea: Idea;
  /** By lesson: a program somebody is writing. This one never leaves the browser. */
  code: string;
}
export type Kind = keyof Work;

export interface Item<K extends Kind = Kind> {
  key: string;
  id: string;
  data: Work[K];
  /** The account has it. */
  sent: boolean;
  raw: string;
}

const PREFIX = 'tinker:work:';
const NOBODY = 'nobody';
const KINDS: readonly Kind[] = ['lesson', 'answer', 'placement', 'note', 'idea', 'code'];
/** More than the course has questions. Someone who never signs in would fill their browser up. */
const MOST_ANSWERS = 500;

const owner = (): string => readStored(LS_KEY.signedIn) ?? NOBODY;
const keyOf = (kind: Kind, id: string, whose = owner()) => `${PREFIX}${whose}:${kind}:${id}`;

function readItem<K extends Kind>(key: string, id: string): Item<K> | null {
  const raw = readStored(key);
  const item = parseStored(raw) as { data?: Work[K]; sent?: boolean } | null;
  return raw !== null && item?.data !== undefined ? { key, id, data: item.data, sent: item.sent === true, raw } : null;
}

/** Everything of one kind that somebody has here. */
export function items<K extends Kind>(kind: K, whose = owner()): Item<K>[] {
  const start = keyOf(kind, '', whose);
  return storedKeys().flatMap((key) => (key.startsWith(start) ? (readItem<K>(key, key.slice(start.length)) ?? []) : []));
}
export const unsent = <K extends Kind>(kind: K, whose = owner()): Item<K>[] => items(kind, whose).filter((i) => !i.sent);
/** Whether something hasn't reached the account. A program somebody is writing stays here on purpose. */
export const hasUnsent = (): boolean => KINDS.some((kind) => kind !== 'code' && unsent(kind).length > 0);
export const read = <K extends Kind>(kind: K, id: string, whose = owner()): Item<K> | null => readItem<K>(keyOf(kind, id, whose), id);

const listeners = new Map<Kind, Set<() => void>>();
const news = new Set<Kind>();
/** Tells whoever is watching, once, after everything that is going on has been written. */
function changed(kinds: Iterable<Kind>): void {
  if (news.size === 0) {
    queueMicrotask(() => {
      const kindsNow = [...news];
      news.clear();
      for (const kind of kindsNow) listeners.get(kind)?.forEach((fn) => fn());
    });
  }
  for (const kind of kinds) news.add(kind);
}
/** Calls `fn` when work of this kind changes, here or in another tab. It can be called when nothing has. */
export function watch(kind: Kind, fn: () => void): () => void {
  const all = listeners.get(kind) ?? new Set();
  listeners.set(kind, all.add(fn));
  return () => void all.delete(fn);
}
/**
 * How something is written down. Null when the account has it and its owner has signed
 * out here. That can happen while it is on its way, there or back, and then it goes.
 */
const entry = (key: string, data: Work[Kind], sent: boolean): string | null =>
  sent && !key.startsWith(`${PREFIX}${owner()}:`) ? null : JSON.stringify({ data, sent });
/** Says whether it will outlive the page. */
function put<K extends Kind>(kind: K, key: string, data: Work[K], sent: boolean): boolean {
  const raw = entry(key, data, sent);
  if (raw !== readStored(key)) changed([kind]);
  return store(key, raw);
}

export function write<K extends Kind>(kind: K, id: string, data: Work[K], whose = owner()): void {
  put(kind, keyOf(kind, id, whose), data, false);
}

/** The account has this one now. If it has changed since it went, it has to go again. */
export function markSent(item: Item): void {
  if (readStored(item.key) !== item.raw) return;
  store(item.key, entry(item.key, item.data, true));
}
/** For what the account has, and nobody here needs again. */
export const drop = (item: Item): void => void store(item.key, null);

export interface LessonPage {
  /** Null until they have done something in the lesson, or been there long enough. */
  now(): LessonRecord | null;
  change(how?: (record: LessonRecord, now: number) => LessonRecord): void;
}
/**
 * A lesson's record, for a page that shows it while it changes. It is always about
 * whoever is signed in here at that moment: a page can stay open while somebody else
 * signs in, and nobody goes on from where the last person was. The page remembers
 * what it has seen, for when the browser loses its copy.
 */
export function lessonPage(slug: string): LessonPage {
  let whose = owner();
  let seen: LessonRecord | null = null;
  const now = () => {
    if (whose !== owner()) [whose, seen] = [owner(), null];
    const kept = read('lesson', slug)?.data;
    if (kept) seen = seen ? mergeLessons(seen, kept) : kept;
    return seen;
  };
  return {
    now,
    change(how = (r) => r) {
      const time = Date.now();
      const before = now() ?? newRecord(time);
      seen = how({ ...before, lastSeen: Math.max(before.lastSeen, time) }, time);
      write('lesson', slug, seen);
    },
  };
}

export function addAnswer(answer: Answer, whose = owner()): void {
  write('answer', crypto.randomUUID(), answer, whose);
  const all = items('answer', whose).sort((a, b) => a.data.answered_at - b.data.answered_at);
  all.slice(0, Math.max(0, all.length - MOST_ANSWERS)).forEach(drop);
}

const newer = (a: Placement, b: Placement) => (Date.parse(b.taken_at) > Date.parse(a.taken_at) ? b : a);

/** What the account has already, as it is written down here. */
export const settled = (whose: string): ReadonlyMap<string, string> =>
  new Map([...items('lesson', whose), ...items('placement', whose)].flatMap((i) => (i.sent ? [[i.key, i.raw]] : [])));

/**
 * Adds what somebody's account knows to what this browser knows. `had` is what was
 * settled when we asked. The account's own copy of that is the one to keep, because
 * it has put right what a wrong clock wrote here.
 */
export function receive(whose: string, lessons: Record<string, LessonRecord>, placements: Record<string, Placement>, had = settled(whose)): void {
  for (const [slug, record] of Object.entries(lessons)) {
    const key = keyOf('lesson', slug, whose);
    // With itself, to get it in the same order as every other record.
    const theirs = mergeLessons(record, record);
    const here = readItem<'lesson'>(key, slug);
    const all = !here || had.get(key) === here.raw ? theirs : mergeLessons(here.data, theirs);
    put('lesson', key, all, JSON.stringify(all) === JSON.stringify(theirs));
  }
  for (const [course, theirs] of Object.entries(placements)) {
    const key = keyOf('placement', course, whose);
    const mine = readItem<'placement'>(key, course);
    if (!mine || had.get(key) === mine.raw || newer(theirs, mine.data) === theirs) put('placement', key, theirs, true);
  }
}

/** The account has this idea, which can be a newer one than was sent. */
export function ideaArrived(whose: string, module: string, text: string, updatedAt: string | null): void {
  put('idea', keyOf('idea', module, whose), { text, written_at: updatedAt === null ? 0 : Date.parse(updatedAt) }, true);
}

/** Writes down what somebody has typed. The page says who, because it can be a moment behind on who is signed in. */
export function typeNote(whose: string, slug: string, text: string): void {
  const { base = '', based_on = null } = read('note', slug, whose)?.data ?? {};
  put('note', keyOf('note', slug, whose), { text, base, based_on }, text === base);
}
/** The account has kept `text`, which may not be the last thing they typed. */
export function noteSaved(item: Item<'note'>, updatedAt: string): void {
  const now = readItem<'note'>(item.key, item.id);
  if (now) put('note', item.key, { text: now.data.text, base: item.data.text, based_on: updatedAt }, now.data.text === item.data.text);
}
/** The account has these words. What was typed here and isn't there yet is added to them. */
export function noteArrived(whose: string, slug: string, body: string, updatedAt: string | null): void {
  const key = keyOf('note', slug, whose);
  const now = readItem<'note'>(key, slug)?.data ?? { text: '', base: '', based_on: null };
  // An answer that left before the last save. An account never loses a note, so nothing at all is older too.
  if (now.based_on !== null && (updatedAt === null || updatedAt < now.based_on)) return;
  const text = now.based_on === updatedAt ? now.text : mergeText(now.base, now.text, body);
  put('note', key, { text, base: body, based_on: updatedAt }, text === body);
}

/** Two pieces of work about the same thing. Null if they can't be one, like two programs. */
function together(kind: Kind, theirs: Work[Kind], found: Work[Kind]): Work[Kind] | null {
  if (kind === 'lesson') return mergeLessons(theirs as LessonRecord, found as LessonRecord);
  if (kind === 'placement') return newer(found as Placement, theirs as Placement);
  if (kind === 'idea') return (found as Idea).written_at > (theirs as Idea).written_at ? found : theirs;
  return JSON.stringify(theirs) === JSON.stringify(found) ? theirs : null;
}
/** Somebody has signed in, and what was done here before that is theirs. */
export function adopt(user: string): void {
  for (const kind of KINDS) {
    for (const item of items(kind, NOBODY)) {
      const key = keyOf(kind, item.id, user);
      const theirs = readItem(key, item.id);
      const found = kind === 'lesson' ? { ...(item.data as LessonRecord), guest: true as const } : item.data;
      const all = theirs ? together(kind, theirs.data, found) : found;
      // Theirs stays as it is, and this one is here when they sign out again.
      if (all === null) continue;
      // It leaves its old place once it has a new one that outlives the page.
      if (all === theirs?.data || put(kind, key, all, false)) drop(item);
    }
  }
}

/** Takes somebody's work out of this browser, except what isn't in their account yet. It goes there when they are back. */
export function forgetSent(user: string): void {
  for (const kind of KINDS) items(kind, user).filter((i) => i.sent).forEach(drop);
  changed(KINDS);
}
/** Takes all of it out, for when the account is gone too. */
export function forget(user: string): void {
  for (const kind of KINDS) items(kind, user).forEach(drop);
  changed(KINDS);
}

/** What the site wrote down until December 2026, in the shape it has now. */
export function bringOldWork(): void {
  const old = readOldWork();
  for (const [slug, record] of old.lessons) {
    const key = keyOf('lesson', slug, NOBODY);
    const now = readItem<'lesson'>(key, slug)?.data;
    put('lesson', key, now ? mergeLessons(now, record) : record, false);
  }
  for (const { user, id, answer } of old.answers) put('answer', keyOf('answer', id, user), answer, false);
  if (old.placement) put('placement', keyOf('placement', old.placement.course, NOBODY), old.placement.data, false);
  if (isKept()) forgetOldWork();
}

// None of this is for the server, which builds the pages with the same code.
if (typeof document !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key === LS_KEY.signedIn || e.key.startsWith(PREFIX)) changed(KINDS);
  });
  // Back and forward can bring a page back as it was a while ago.
  window.addEventListener('pageshow', (e) => e.persisted && changed(KINDS));
  bringOldWork();
}
