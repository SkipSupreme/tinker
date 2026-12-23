/** Runs a lesson page: which step is open, moving on, and the finish. */
import { isAuthed } from '../auth-state';
import { announce, celebrateLesson, celebrateModule, prefersStillness } from '../celebrate';
import { TINKER_EVENT, type StuckDetail } from '../events';
import { isLessonFinished, readDone, recordLocalFinish, recordLocalView, setLessonFinished, writeDone } from '../local-progress';
import { showProgress } from '../my-progress';
import { post } from '../post';
import { play } from '../sound';
import { mountKeyIdea, mountSaveLesson, showDue } from './account';
import { saveAnswer } from './answers';
import { startQuestion, type Question } from './questions';

const STUCK_AFTER_MS = 60_000;
/** Long enough to skip people who only clicked through. */
const COUNTS_AS_A_VISIT_MS = 2_000;

/** Changes when the lesson gains, loses or moves a step, but not when its words do. */
function versionOf(steps: readonly HTMLElement[]): string {
  const shape = steps.map((step) => step.dataset.stepId ?? '').join(' ');
  return [...shape].reduce((hash, c) => (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0, 7).toString(36);
}

/** Into the account if there is one, otherwise (or if that fails) into this browser. */
async function record(path: string, slug: string, keepHere: (slug: string) => void): Promise<void> {
  if (!(await isAuthed()) || (await post(path, { lesson_slug: slug })) !== 'sent') keepHere(slug);
}

export function startLesson(root: HTMLElement): void {
  const find = <T extends HTMLElement>(name: string) => document.querySelector<T>(`[data-${name}]`)!;
  const slug = root.dataset.lessonSlug!;
  const steps = [...root.querySelectorAll<HTMLElement>('[data-step]')];
  const total = steps.length;
  const finishCard = find('finish');
  const track = find('lesson-track');
  const counter = find('step-counter');
  const resume = find('resume');

  track.setAttribute('aria-valuemax', String(total));

  const version = versionOf(steps);
  const stored = readDone(slug, version);
  /** With every step showing, someone can do a later one first, so this can have gaps. */
  let done = stored ?? steps.map(() => isLessonFinished(slug));
  /** The first step that isn't done, or -1. */
  const open = () => done.indexOf(false);

  const questions = new Map<number, Question>();
  steps.forEach((step, i) => {
    step.tabIndex = -1;
    step.querySelector('[data-continue]')?.addEventListener('click', () => moveOn(i));
    const question = startQuestion(step, {
      onDone(result) {
        void saveAnswer({ step_id: step.dataset.stepId!, ...result });
        moveOn(i);
      },
      onActivity: () => offerHelpLater(),
    });
    if (question) questions.set(i, question);
  });

  function render() {
    const at = open();
    const finished = at === -1;
    const count = done.filter(Boolean).length;
    steps.forEach((step, i) => (step.dataset.state = done[i] ? 'done' : i === at ? 'open' : 'later'));
    root.classList.toggle('is-finished', finished);
    counter.textContent = finished ? `All ${total} steps done` : `Step ${at + 1} of ${total}`;
    track.style.setProperty('--done', String(count / total));
    track.setAttribute('aria-valuenow', String(count));
    resume.hidden = at < 1;
    resume.textContent = `Pick up at step ${at + 1}`;
    showAll.hidden = finished;
  }

  function show(el: HTMLElement, block: ScrollLogicalPosition) {
    el.scrollIntoView({ block, behavior: prefersStillness() ? 'auto' : 'smooth' });
    el.focus({ preventScroll: true });
  }

  let counted = false;
  function countVisit() {
    if (counted) return;
    counted = true;
    void record('/api/progress/view', slug, recordLocalView);
  }

  function moveOn(from: number) {
    play('tick');
    countVisit();
    done[from] = true;
    // The same lesson can be further along in another tab, so only ever add to it.
    const elsewhere = readDone(slug, version);
    writeDone(slug, version, done.map((d, i) => d || !!elsewhere?.[i]));
    render();
    offerHelpLater();
    if (open() === -1) return finish();
    const after = done.indexOf(false, from);
    show(steps[after === -1 ? open() : after], 'start');
  }

  function finish() {
    const firstTime = !isLessonFinished(slug);
    setLessonFinished(slug, true);
    void record('/api/progress/complete', slug, recordLocalFinish);
    void showDue(find('due'));
    show(finishCard, 'center');
    if (!firstTime) return;
    if (root.dataset.moduleEnd) celebrateModule(finishCard);
    else celebrateLesson(finishCard);
  }

  // The otter offers a hint once a question has been left alone for a while.
  let stuck = 0;
  const offer = (showHint: StuckDetail['showHint']) => window.dispatchEvent(new CustomEvent<StuckDetail>(TINKER_EVENT.stuck, { detail: { showHint } }));
  function offerHelpLater() {
    clearTimeout(stuck);
    offer(null);
    if (!questions.get(open())?.hint()) return;
    stuck = window.setTimeout(() => {
      if (!document.hidden) offer(questions.get(open())?.hint() ?? null);
    }, STUCK_AFTER_MS);
  }

  resume.addEventListener('click', () => show(steps[open()], 'start'));

  const showAll = find('show-all');
  showAll.addEventListener('click', () => {
    const on = root.classList.toggle('is-showing-all');
    showAll.textContent = on ? 'Show one step at a time' : 'Show every step';
  });

  // Two taps, so a stray one costs nothing.
  const restart = find('restart');
  let armed = 0;
  const disarm = () => {
    clearTimeout(armed);
    armed = 0;
    restart.textContent = 'Start this lesson over';
  };
  restart.addEventListener('click', () => {
    if (!armed) {
      restart.textContent = 'Tap again to clear your answers';
      armed = window.setTimeout(disarm, 4000);
      return;
    }
    disarm();
    done = steps.map(() => false);
    writeDone(slug, version, done);
    setLessonFinished(slug, false);
    questions.forEach((q) => q.reset());
    render();
    offerHelpLater();
    show(steps[0], 'start');
    announce('Starting over from step 1.');
  });

  const settleDone = () => questions.forEach((q, i) => done[i] && q.settle());
  settleDone();
  render();
  offerHelpLater();
  if (open() === -1) void showDue(find('due'));

  // Finished on another device: open everything, without the fanfare.
  if (!stored) {
    void showProgress((progress) => {
      if (done.includes(true) || !progress.get(slug)?.finished) return;
      done = steps.map(() => true);
      settleDone();
      render();
    });
  }
  window.setTimeout(countVisit, COUNTS_AS_A_VISIT_MS);
  void isAuthed().then((yes) => root.classList.toggle('is-signed-in', yes));
  void mountKeyIdea(root);
  void mountSaveLesson(root.querySelector<HTMLButtonElement>('[data-save-lesson]')!, slug);
}
