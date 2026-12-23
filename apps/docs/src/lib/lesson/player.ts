/** Runs a lesson page: which step is open, moving on, and the finish. */
import { isAuthed } from '../auth-state';
import { announce, celebrateLesson, celebrateModule, prefersStillness } from '../celebrate';
import { TINKER_EVENT, type StuckDetail } from '../events';
import { hasStep, isLessonFinished, readStep, recordLocalFinish, recordLocalView, setLessonFinished, writeStep } from '../local-progress';
import { showProgress } from '../my-progress';
import { play } from '../sound';
import { mountKeyIdea, mountSaveLesson, showDue } from './account';
import { post, saveAnswer, sendUnsentAnswers } from './answers';
import { startQuestion, type Question } from './questions';

const STUCK_AFTER_MS = 60_000;
/** Long enough to skip people who only clicked through. */
const COUNTS_AS_A_VISIT_MS = 2_000;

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

  const openedBefore = hasStep(slug);
  /** Steps before this one are done. Equal to `total` when the lesson is. */
  let open = Math.min(readStep(slug), total);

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
    const done = open >= total;
    steps.forEach((step, i) => (step.dataset.state = i < open ? 'done' : i === open ? 'open' : 'later'));
    root.classList.toggle('is-finished', done);
    counter.textContent = done ? `All ${total} steps done` : `Step ${open + 1} of ${total}`;
    track.style.setProperty('--done', String(open / total));
    track.setAttribute('aria-valuenow', String(open));
    resume.hidden = done || open === 0;
    resume.textContent = `Pick up at step ${open + 1}`;
    showAll.hidden = done;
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
    // With every step showing, someone can finish a later one first.
    if (from < open) {
      show(steps[from + 1] ?? finishCard, 'start');
      return;
    }
    open = from + 1;
    writeStep(slug, open);
    render();
    offerHelpLater();
    if (open < total) show(steps[open], 'start');
    else finish();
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
    if (!questions.get(open)?.hint()) return;
    stuck = window.setTimeout(() => {
      if (!document.hidden) offer(questions.get(open)?.hint() ?? null);
    }, STUCK_AFTER_MS);
  }

  resume.addEventListener('click', () => show(steps[open], 'start'));

  const showAll = find('show-all');
  showAll.addEventListener('click', () => {
    const on = root.classList.toggle('is-showing-all');
    showAll.setAttribute('aria-pressed', String(on));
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
    open = 0;
    writeStep(slug, 0);
    setLessonFinished(slug, false);
    questions.forEach((q) => q.reset());
    render();
    offerHelpLater();
    show(steps[0], 'start');
    announce('Starting over from step 1.');
  });

  const settleDone = () => questions.forEach((q, i) => i < open && q.settle());
  settleDone();
  render();
  offerHelpLater();
  if (open >= total) void showDue(find('due'));

  // Finished on another device: open everything, without the fanfare.
  if (!openedBefore) {
    void showProgress((progress) => {
      if (open > 0 || !progress.get(slug)?.finished) return;
      open = total;
      settleDone();
      render();
    });
  }
  window.setTimeout(countVisit, COUNTS_AS_A_VISIT_MS);
  void isAuthed().then((yes) => root.classList.toggle('is-signed-in', yes));
  void mountKeyIdea(root);
  void mountSaveLesson(root.querySelector<HTMLButtonElement>('[data-save-lesson]')!, slug);
  void sendUnsentAnswers();
}
