#!/usr/bin/env node
// Lives one learner's account from sign-up to deletion, on two devices.
//   node scripts/qa/account.mjs [--base URL] [--browser webkit] [--shots DIR]
// The address is on example.com, which can't belong to anyone, and the account
// is deleted at the end even when a check fails. Against serve.mjs it also skips
// ahead to the day the first questions come back, and breaks a page on purpose.
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { tick } from './exercise.mjs';
import { answer, finishLesson } from './learner.mjs';
import { launch, onException, picture } from './run.mjs';

const str = { type: 'string' };
const { values: args } = parseArgs({ options: { base: str, browser: str, shots: str } });
const BASE = args.base ?? 'https://learntinker.com';
// Safari's Tab only stops at boxes to type in. With Option it stops at links and buttons too.
const TAB = args.browser === 'webkit' ? 'Alt+Tab' : 'Tab';
const probe = { path: fileURLToPath(new URL('./probe.js', import.meta.url)) };
const who = { email: `tinker-check-${Date.now().toString(36)}@example.com`, old: 'correct horse battery', fresh: 'staple the other horse' };
if (args.shots) mkdirSync(args.shots, { recursive: true });

const problems = [];
let doing = '';
const fail = (what) => problems.push(`${doing}: ${what}`);
const expect = (ok, what) => ok || fail(what);

const browser = await launch(args.browser);
async function device(name, viewport, theme) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', hasTouch: true });
  await context.addInitScript((t) => localStorage.setItem('theme', t), theme);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.setDefaultNavigationTimeout(30_000);
  await page.addInitScript(probe);
  // That's how WebKit puts it when a request is dropped because the page was left. Ours never go to another site.
  await onException(page, (what) => what.includes('due to access control checks') || fail(`${name} exception: ${what}`));
  /** Everything the page has sent to the server, and how that went. */
  const sent = [];
  page.on('response', (r) => {
    const path = new URL(r.url()).pathname;
    if (r.status() >= 500) fail(`${name} got ${r.status()} from ${path}`);
    if (r.request().method() !== 'GET') sent.push({ path, status: r.status() });
  });
  return {
    name,
    page,
    sent,
    /** What this browser still holds of anybody's work. */
    keeps: () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('tinker:work:'))),
    at: () => new URL(page.url()).pathname.replace(/(.)\/$/, '$1'),
    go: (path) => page.goto(BASE + path, { waitUntil: 'load' }),
    /** `within` is for a dialog or a panel, which has the rest of the page behind it. */
    async look(shot, within = 'body') {
      await page.evaluate(() => document.fonts.ready);
      await tick(page, 350);
      if (args.shots) await picture(page, `${args.shots}/${shot}.${name}.png`, { fullPage: true });
      for (const check of ['layout', 'names', 'contrast', 'touch']) {
        const found = await page.evaluate(([c, root]) => window.__qa[c](document.querySelector(root)), [check, within]);
        for (const i of found) fail(`${name} ${shot} ${i.type}: ${i.detail}`);
      }
    },
    /** Which modules and lessons the course page shows as finished. */
    async finished() {
      await page.goto(`${BASE}/lessons`, { waitUntil: 'networkidle' });
      return page.locator('[data-lesson][data-progress="finished"]').count();
    },
  };
}
const laptop = await device('laptop', { width: 1100, height: 900 }, 'light');
const phone = await device('phone', { width: 375, height: 760 }, 'dark');

async function signIn(d, password, path = '/auth?mode=signin') {
  await d.go(path);
  await d.page.locator('#email').fill(who.email);
  await d.page.locator('#password').fill(password);
  await d.page.locator('.card form button.go').click();
}
/** The database behind serve.mjs. Null for a real site, which nobody gets to edit. */
function localDatabase() {
  if (!['localhost', '127.0.0.1'].includes(new URL(BASE).hostname)) return null;
  for (const run of readdirSync(tmpdir()).filter((d) => d.startsWith('tinker-qa-'))) {
    const folder = join(tmpdir(), run, 'v3/d1/miniflare-D1DatabaseObject');
    // Left behind by a server that was killed before it got this far.
    if (!existsSync(folder)) continue;
    for (const file of readdirSync(folder).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite')) {
      const db = new DatabaseSync(join(folder, file));
      if (db.prepare('select id from user where email = ?').get(who.email)) return db;
      db.close();
    }
  }
  throw new Error('no local database has this account in it');
}

const leaves = (d, from = '/auth') => d.page.waitForURL((u) => !u.pathname.startsWith(from)).then(() => d.page.waitForLoadState('load'));

const FIRST = '/lessons/quantities-live-on-a-line/';
/** Questions in that lesson. */
let asked = 0;
const checks = {
  async 'finish a lesson before having an account'() {
    await laptop.go(FIRST);
    asked = await laptop.page.locator('[data-step] .ask').count();
    await finishLesson(laptop.page, fail);
    expect(await laptop.finished() === 1, 'the course page does not show it as finished');
  },
  async 'make an account'() {
    await laptop.go('/auth?mode=signup');
    await laptop.look('sign-up');
    // The browser takes the last one for an address, and the server doesn't.
    for (const [email, password, says] of [['', who.old, 'Type your email'], ['jane', who.old, "doesn't look like an email"], [who.email, 'short', 'at least 8'], ['jane@gmail', who.old, "doesn't look like an email"]]) {
      await laptop.page.locator('#email').fill(email);
      await laptop.page.locator('#password').fill(password);
      await laptop.page.locator('.card form button.go').click();
      await laptop.page.locator('.problem', { hasText: says }).waitFor();
      const box = password === who.old ? '#email' : '#password';
      expect(await laptop.page.locator(box).evaluate((el) => el.getAttribute('aria-invalid') === 'true' && el === document.activeElement), `${box} doesn't say that it's the one`);
    }
    await laptop.look('sign-up-refused');
    await laptop.page.locator('#email').fill(who.email);
    await laptop.page.locator('#password').fill(who.old);
    await laptop.page.locator('.card form button.go').click();
    await leaves(laptop);
    expect(laptop.at() === '/welcome', `went to ${laptop.at()} and not the welcome page`);
    await laptop.look('welcome');
    await laptop.page.getByRole('button', { name: 'Start at the beginning' }).click();
    await leaves(laptop, '/welcome');
    expect(laptop.at() === FIRST.slice(0, -1), `"Start at the beginning" went to ${laptop.at()}`);
    await laptop.go('/welcome');
    expect(laptop.at() === '/lessons', 'the welcome page shows up twice');
    const arrived = laptop.sent.filter((r) => r.path === '/api/steps/answer' && r.status === 204).length;
    expect(arrived === asked, `${arrived} of the ${asked} answers from before the account arrived`);
    expect((await laptop.keeps()).every((k) => !k.startsWith('tinker:work:nobody:')), 'work from before the account still belongs to nobody');
  },
  async 'never see a password in the address'() {
    // What a browser does with the form on its own, before our script has started.
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    for (const path of ['/auth?mode=signin', '/auth?mode=signup']) {
      await page.goto(BASE + path);
      expect(await page.locator('.card form').getAttribute('method') === 'post', `${path} would put it there`);
      expect(await page.locator('.card form button.go').isDisabled(), `${path} can be sent before the script is ready`);
    }
    await context.close();
  },
  async 'be refused a second account on the same address'() {
    await phone.go('/auth?mode=signup');
    await phone.page.locator('#email').fill(who.email);
    await phone.page.locator('#password').fill(who.old);
    await phone.page.locator('.card form button.go').click();
    await phone.page.locator('.problem').waitFor();
    expect(await phone.page.locator('.problem a').count() === 1, 'no way on to signing in');
    await phone.look('taken');
  },
  async 'sign in on a phone and find the progress there'() {
    await signIn(phone, 'not the password');
    await phone.page.locator('.problem').waitFor();
    await phone.look('wrong-password');
    await signIn(phone, who.old);
    await leaves(phone);
    expect(phone.at() === '/lessons', `went to ${phone.at()}`);
    expect(await phone.finished() === 1, 'the finished lesson is missing');
    expect(!(await phone.page.locator('.sign-in').isVisible()), '"Sign in" still shows');
  },
  async 'write a note and save a lesson'() {
    const { page } = laptop;
    await laptop.go(FIRST);
    await page.getByRole('button', { name: 'Notes' }).click();
    await page.locator('[role="dialog"] textarea').fill('Distance is never negative.\nThe sign says which way.');
    await page.getByText('Saved', { exact: true }).waitFor();
    await laptop.look('notes', '[role="dialog"]');
    await page.keyboard.press('Escape');
    expect(await page.getByRole('button', { name: 'Notes' }).evaluate((b) => b === document.activeElement), 'closing the notes loses the focus');
    const save = page.locator('[data-save-lesson]');
    await save.click();
    await page.locator('[data-save-lesson]', { hasText: 'Remove it?' }).waitFor();
    await phone.go('/me/bookmarks');
    expect(await phone.page.getByText('Distance is never negative.').count() === 1, 'the note is not on the phone');
    expect(await phone.page.locator('[data-remove]').count() === 1, 'the saved lesson is not on the phone');
    await phone.look('saved');
    await phone.page.locator('[data-remove]').click();
    await phone.page.locator('[data-remove]').waitFor({ state: 'detached' });
    await phone.page.reload();
    expect(await phone.page.locator('[data-remove]').count() === 0, 'a removed lesson came back');
  },
  async 'use the menu with the keyboard'() {
    const { page } = laptop;
    await laptop.go('/lessons');
    const face = page.getByRole('button', { name: 'Your account' });
    await face.focus();
    await page.keyboard.press('Enter');
    await page.locator('#user-menu').waitFor();
    await page.keyboard.press(TAB);
    expect(await page.evaluate(() => document.activeElement?.getAttribute('href')) === '/review/', 'Tab does not go into the menu');
    await laptop.look('menu');
    await page.keyboard.press('Escape');
    expect(await page.locator('#user-menu').count() === 0, 'Escape does not close it');
    expect(await face.evaluate((b) => b === document.activeElement), 'Escape loses the focus');
  },
  async 'change the settings'() {
    const { page } = laptop;
    await laptop.go('/me');
    await laptop.look('account');
    await page.getByLabel('Name on certificates').fill('Ada Lovelace');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByText('Saved.', { exact: true }).waitFor();
    await laptop.go('/me');
    expect(await page.getByLabel('Name on certificates').inputValue() === 'Ada Lovelace', 'the name did not stick');
    // The page can have been open for somebody else, from before this account signed in.
    await page.locator('[data-settings] [name="account"]').evaluate((field) => (field.value = 'somebody else'));
    await page.getByLabel('Name on certificates').fill('Grace Hopper');
    await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Save', exact: true }).click()]);
    expect(await page.getByLabel('Name on certificates').inputValue() === 'Ada Lovelace', 'a page left open by another account changed the settings of this one');
    await laptop.go('/me/certificate/m1-pre-algebra/');
    expect(laptop.at() === '/me', 'there is a certificate for an unfinished module');
  },
  async 'see nothing to review yet'() {
    await phone.go('/review');
    await phone.page.getByText('Nothing to review.').waitFor();
    await phone.look('review-empty');
  },
  async 'review the answers from before the account, once they are due'() {
    const db = localDatabase();
    if (!db) return;
    const { page } = phone;
    const mine = 'from fsrs_card where user_id = (select id from user where email = ?)';
    const due = () => db.prepare(`select count(*) as n ${mine} and due < ?`).get(who.email, Date.now()).n;
    expect(db.prepare(`select count(*) as n ${mine}`).get(who.email).n === asked, 'not every answer has a day to come back');
    expect(due() === 0, 'an answer from a minute ago is due already');
    db.prepare('update fsrs_card set due = 1 where user_id = (select id from user where email = ?)').run(who.email);
    await laptop.go('/lessons');
    await phone.go('/review');
    await phone.look('review');
    for (let i = 0; i < asked; i++) {
      const card = page.locator('[data-card]:not([hidden])');
      expect(await card.count() === 1, `${await card.count()} questions show at once`);
      await answer(card.locator('[data-step]'), fail);
      if (i === 0) await phone.look('review-answered');
      await card.locator('[data-onward]').click();
    }
    await page.getByRole('heading', { name: 'That was all of them.' }).waitFor();
    await phone.look('review-done');
    expect(due() === 0, `${due()} of the reviewed questions are still due`);
    db.close();
    await phone.go('/review');
    expect(await page.getByText('Nothing to review.').count() === 1, 'the same questions come up again');
  },
  async 'change the password, which signs the phone out'() {
    const { page } = laptop;
    await laptop.go('/me');
    await page.locator('#current-password').scrollIntoViewIfNeeded();
    const form = page.locator('form', { has: page.locator('#current-password') });
    const attempt = async (current) => {
      await page.locator('#current-password').fill(current);
      await page.locator('#new-password').fill(who.fresh);
      await form.locator('button.plain').click();
      await form.locator('[role="status"]:not(:empty)').waitFor();
      const said = await form.locator('[role="status"]').innerText();
      return said;
    };
    expect(!(await attempt('not the password')).startsWith('Saved'), 'the wrong password was accepted');
    await page.waitForTimeout(200);
    const said = await attempt(who.old);
    expect(said.startsWith('Saved'), `it said "${said}"`);
    who.old = who.fresh;
    await phone.go('/me');
    expect(phone.at() === '/auth', 'the phone is still signed in');
    await signIn(phone, who.old, '/auth?mode=signin&callbackURL=%2Fme');
    await leaves(phone);
    expect(phone.at() === '/me', `signing in from /me went to ${phone.at()}`);
    await phone.look('account');
  },
  async 'only be sent to pages on this site'() {
    for (const evil of ['https://example.com/', '//example.com', '/\\example.com', '/.//example.com', '/a/..//example.com', '/%2e//example.com', 'javascript:alert(1)']) {
      await phone.go(`/auth?mode=signin&callbackURL=${encodeURIComponent(evil)}`);
      expect(phone.page.url().startsWith(BASE) && phone.at() === '/lessons', `${evil} led to ${phone.page.url()}`);
    }
  },
  async 'sign out'() {
    const { page } = phone;
    await phone.go('/lessons');
    await page.getByRole('button', { name: 'Your account' }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.waitForURL(`${BASE}/`);
    expect(await page.locator('.sign-in').isVisible(), '"Sign in" is not back');
    const left = await phone.keeps();
    expect(left.length === 0, `the next person here would inherit ${left.join(', ')}`);
    await phone.go('/me/bookmarks');
    expect(phone.at() === '/auth', 'the saved page still opens');
  },
  async 'take the quiz without knowing anything'() {
    const { page } = phone;
    await phone.go('/diagnostic');
    await phone.look('quiz-start');
    await page.getByRole('button', { name: 'Start the quiz' }).click();
    await page.locator('.count').waitFor();
    let questions = 0;
    for (; questions < 10 && await page.locator('.count').count(); questions++) {
      if (questions === 0) await phone.look('quiz');
      await page.getByRole('button', { name: "I don't know this one" }).click();
      await tick(page, 60);
    }
    expect(questions >= 6 && questions <= 9, `it asked ${questions} questions`);
    await page.getByRole('heading', { name: 'Start with Pre-algebra.' }).waitFor();
    await phone.look('quiz-result');
    expect(await page.getByRole('link', { name: 'Start the first lesson' }).getAttribute('href').then((h) => h.startsWith(FIRST.slice(0, -1))), 'it does not lead to the first lesson');
  },
  async 'see a page of ours when something breaks'() {
    const db = localDatabase();
    if (!db) return;
    // The page reads this table, and for a moment there is none.
    db.exec('alter table user_profile rename to away');
    try {
      const res = await laptop.page.request.get(`${BASE}/me`);
      const text = await res.text();
      expect(res.status() === 500 && text.includes('That page broke.'), `answers ${res.status()} with ${text.length} characters`);
    } finally {
      db.exec('alter table away rename to user_profile');
      db.close();
    }
  },
  async 'get lost'() {
    const res = await laptop.go('/no-such-page');
    expect(res.status() === 404, `answers ${res.status()}`);
    await laptop.look('lost');
  },
  async 'delete the account'() {
    const { page } = laptop;
    await laptop.go('/me');
    await page.getByRole('button', { name: 'Delete my account' }).click();
    await laptop.look('delete', 'dialog');
    await page.getByRole('button', { name: 'Keep it' }).click();
    expect(!(await page.locator('dialog').isVisible()), '"Keep it" does not close the question');
    await page.getByRole('button', { name: 'Delete my account' }).click();
    await page.getByRole('button', { name: 'Delete it' }).click();
    await page.waitForURL(`${BASE}/`);
    who.gone = true;
    expect(await page.locator('.sign-in').isVisible(), '"Sign in" is not back');
    expect((await laptop.keeps()).length === 0, 'the deleted account left something in the browser');
    await signIn(phone, who.old);
    await phone.page.locator('.problem').waitFor();
  },
};

const started = Date.now();
try {
  for (const [name, run] of Object.entries(checks)) {
    doing = name;
    const before = problems.length;
    await run().catch((e) => fail(String(e.message).split('\n').slice(0, 2).join(' ').slice(0, 240)));
    console.log(`${problems.length === before ? 'ok  ' : 'FAIL'} ${name}`);
  }
} finally {
  if (!who.gone) {
    await laptop.go('/').catch(() => {});
    const status = await laptop.page
      .evaluate(async () => {
        const session = await fetch('/api/auth/get-session').then((r) => r.json());
        return session ? fetch('/api/me', { method: 'DELETE', headers: { 'x-tinker-account': session.user.id } }).then((r) => r.status) : 'not signed in';
      })
      .catch((e) => e.message);
    console.log(`Deleted ${who.email} through the API: ${status}`);
  }
  await browser.close();
}
for (const p of problems) console.log(`  ${p}`);
console.log(`\n${problems.length ? `${problems.length} problems` : 'All fine'}, ${Math.round((Date.now() - started) / 1000)}s, ${BASE}`);
process.exitCode = problems.length ? 1 : 0;
