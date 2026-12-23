/** Runs a lesson page: which step is open, moving on, and the finish. */
import { onSession } from '../auth-state';
import { announce, celebrateLesson, celebrateModule } from '../celebrate';
import { TINKER_EVENT, type StuckDetail } from '../events';
import { startedOver, stepsDone, withStep, type LessonRecord } from '../lesson-record';
import { showProgress } from '../my-progress';
import { glideTo } from '../scroll';
import { play } from '../sound';
import { isKept } from '../storage';
import { flush } from '../sync';
import { addAnswer, lessonPage, read } from '../work';
import { mountKeyIdea, mountSaveLesson, showDue } from './account';
import { loadFormulaFonts } from './formula-fonts';
import { startQuestion, type Question } from './questions';

const STUCK_AFTER_MS = 60_000;
/** Whoever is doing one of these isn't stuck. */
const BUSY = ['input', 'keydown', 'pointerdown'];
/** Long enough to skip people who only clicked through. */
const COUNTS_AS_A_VISIT_MS = 2_000;
/** What is on the screen loads first. */
const LOOK_AHEAD_AFTER_MS = 1_000;

/** What a step is called in the learner's record. With its place instead, adding one would move everybody's bookmark. */
const nameOf = (step: HTMLElement): string => step.dataset.stepId?.split('#')[1] ?? step.querySelector('.step-title')!.textContent!.trim();

/** Loads the widgets of a step before they are scrolled into view, so that they work the moment they are. */
const loadWidgets = (step?: HTMLElement) =>
  step?.querySelectorAll('astro-island[ssr]').forEach((widget) => void import(/* @vite-ignore */ widget.getAttribute('component-url')!).catch(() => {}));

export function startLesson(root: HTMLElement): void {
  const find = <T extends HTMLElement>(name: string) => document.querySelector<T>(`[data-${name}]`)!;
  const slug = root.dataset.lessonSlug!;
  const inModule = root.dataset.moduleLessons!.split(' ');
  const steps = [...root.querySelectorAll<HTMLElement>('[data-step]')];
  const names = steps.map(nameOf);
  const finishCard = find('finish');
  /** The rest of the module and the start of the next one. The last one is for when there is nothing left. */
  const onward = [...finishCard.querySelectorAll<HTMLElement>('[data-next-up]')];
  const leftOver = find('left-over');
  const track = find('lesson-track');
  const counter = find('step-counter');
  const resume = find('resume');
  const showAll = find('show-all');
  const unkept = find('unkept');

  track.setAttribute('aria-valuemax', String(steps.length));

  const mine = lessonPage(slug);
  /** With every step showing, someone can do a later one first, so this can have gaps. */
  let done = steps.map(() => false);
  /** The first step that isn't done, or -1. */
  const open = () => done.indexOf(false);
  /** Null until the server has said. */
  let signedIn: boolean | null = null;
  let lookAhead = 0;

  const isFinished = (lesson: string) => !!read('lesson', lesson)?.data.finished;
  const nextUp = () => onward.find((el) => !inModule.includes(el.dataset.nextUp!) || !isFinished(el.dataset.nextUp!))!;

  const questions = new Map<number, Question>();
  steps.forEach((step, i) => {
    step.tabIndex = -1;
    step.querySelector('[data-continue]')?.addEventListener('click', () => moveOn(i));
    const question = startQuestion(step, {
      onDone(result) {
        addAnswer({ step_id: step.dataset.stepId!, ...result, answered_at: Date.now(), review: false });
        moveOn(i);
      },
      onActivity: () => offerHelpLater(i),
    });
    if (question) questions.set(i, question);
  });

  function render() {
    const before = done;
    done = stepsDone(mine.now(), names);
    questions.forEach((q, i) => {
      if (done[i]) q.settle();
      else if (before[i]) q.reset();
    });
    const at = open();
    const finished = at === -1;
    const count = done.filter(Boolean).length;
    steps.forEach((step, i) => (step.dataset.state = done[i] ? 'done' : i === at ? 'open' : 'later'));
    root.classList.toggle('is-finished', finished);
    counter.textContent = finished ? `All ${steps.length} steps done` : `Step ${at + 1} of ${steps.length}`;
    track.style.setProperty('--done', String(count / steps.length));
    track.setAttribute('aria-valuenow', String(count));
    resume.hidden = at < 1;
    resume.textContent = `Pick up at step ${at + 1}`;
    showAll.hidden = finished;
    unkept.hidden = isKept() || signedIn !== false;
    const moduleDone = inModule.every(isFinished);
    finishCard.dataset.level = moduleDone ? 'module' : 'lesson';
    finishCard.querySelectorAll<HTMLElement>('[data-for]').forEach((el) => (el.hidden = (el.dataset.for === 'module') !== moduleDone));
    const up = nextUp();
    onward.forEach((el) => (el.hidden = el !== up));
    // On the way out of the module, and something in it isn't done.
    leftOver.hidden = moduleDone || inModule.includes(up.dataset.nextUp!);
    leftOver.querySelectorAll<HTMLElement>('[data-left]').forEach((el) => (el.hidden = isFinished(el.dataset.left!)));
    clearTimeout(lookAhead);
    if (finished) return;
    loadWidgets(steps[at]);
    lookAhead = window.setTimeout(() => {
      loadWidgets(steps[at + 1]);
      loadFormulaFonts(root);
    }, LOOK_AHEAD_AFTER_MS);
  }

  /** Writes it down in this browser, and then sends it. */
  function save(change?: (record: LessonRecord, now: number) => LessonRecord) {
    mine.change(change);
    render();
    void flush();
  }

  function show(el: HTMLElement, block: ScrollLogicalPosition) {
    glideTo(el, block);
    el.focus({ preventScroll: true });
  }

  function moveOn(from: number) {
    play('tick');
    const [wasDone, moduleWasDone] = [open() === -1, inModule.every(isFinished)];
    save((r, now) => withStep(r, names[from], names, now));
    offerHelpLater();
    if (open() !== -1) {
      const after = done.indexOf(false, from);
      show(steps[after === -1 ? open() : after], 'start');
      return;
    }
    show(finishCard, 'center');
    if (wasDone) return;
    if (!moduleWasDone && inModule.every(isFinished)) celebrateModule(finishCard);
    else celebrateLesson(finishCard);
  }

  /** How many questions are ready to review, once the answers from this lesson have arrived. */
  const dueAfterSending = () => void flush().then(() => showDue(find('due')));

  // The otter offers a hint once a question has been left alone for a while.
  let stuck = 0;
  /** The one they are on. With every step showing, that isn't always the first open one. */
  let asked = -1;
  const offer = (showHint: StuckDetail['showHint']) => window.dispatchEvent(new CustomEvent<StuckDetail>(TINKER_EVENT.stuck, { detail: { showHint } }));
  function wait() {
    clearTimeout(stuck);
    stuck = window.setTimeout(() => {
      // They are on another page, or in the middle of a note.
      if (document.hidden || document.activeElement?.closest('[role="dialog"]')) return wait();
      stuck = 0;
      offer(questions.get(asked)?.hint() ?? null);
    }, STUCK_AFTER_MS);
  }
  function offerHelpLater(question = open()) {
    asked = question;
    clearTimeout(stuck);
    stuck = 0;
    offer(null);
    if (questions.get(asked)?.hint()) wait();
  }
  BUSY.forEach((type) => root.addEventListener(type, () => stuck && wait()));

  resume.addEventListener('click', () => show(steps[open()], 'start'));

  showAll.addEventListener('click', () => {
    const on = root.classList.toggle('is-showing-all');
    showAll.textContent = on ? 'Show one step at a time' : 'Show every step';
  });

  // It takes two presses, so a stray one costs nothing. Going anywhere else in between takes the first one back.
  const restart = find('restart');
  let armed = false;
  const arm = (on: boolean) => {
    armed = on;
    restart.textContent = on ? 'Press again to clear your answers' : 'Start this lesson over';
  };
  document.addEventListener('pointerdown', (e) => armed && !restart.contains(e.target as Node) && arm(false));
  restart.addEventListener('blur', () => arm(false));
  restart.addEventListener('click', () => {
    if (!armed) {
      arm(true);
      announce(restart.textContent!);
      return;
    }
    arm(false);
    save(startedOver);
    // What they typed and never checked goes too.
    questions.forEach((q) => q.reset());
    offerHelpLater();
    show(steps[0], 'start');
    announce('Starting over from step 1.');
  });

  // Runs now, and again when another tab or the account knows more about this lesson.
  let wasFinished = false;
  showProgress(() => {
    render();
    const finished = open() === -1;
    // Half of it here and half of it on another device, and neither knew that that was all of it.
    if (finished && !mine.now()?.finished) save((r, now) => ({ ...r, finished: now }));
    if (finished && !wasFinished) dueAfterSending();
    wasFinished = finished;
  });
  offerHelpLater();

  const allDone = root.querySelector<HTMLAnchorElement>('[data-all-done]');
  onSession((user) => {
    signedIn = user !== null;
    root.classList.toggle('is-signed-in', signedIn);
    // The certificates are on the account page, and without an account that is a form to sign in.
    if (allDone) allDone.href = signedIn ? '/me' : '/lessons/';
    render();
  });

  // A tab that opened in the background isn't a visit.
  let seenFor = 0;
  const clock = window.setInterval(() => {
    if (document.hidden) return;
    seenFor += 250;
    if (seenFor < COUNTS_AS_A_VISIT_MS) return;
    clearInterval(clock);
    save();
  }, 250);

  mountKeyIdea(root);
  mountSaveLesson(find<HTMLButtonElement>('save-lesson'), slug);
}
