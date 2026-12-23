/** The two kinds of question. Lessons and the review page both use these. */
import { findMistake, flipSign, gradeNumber, type Grade, type Target } from '../answer';
import { isAuthed } from '../auth-state';
import { celebrateCorrect, shake } from '../celebrate';
import { radioAfter } from '../radios';
import { glideTo } from '../scroll';
import { play } from '../sound';
import type { Rating } from '../work';

const TRIES_BEFORE_HINT = 2;

/** What a wrong number says about the mistake, when the author wrote nothing for it. */
const DIAGNOSIS: Record<Exclude<Grade, 'right'>, string> = {
  rounded: 'Right so far. This one needs another decimal place.',
  close: 'Very close. Check your rounding.',
  'wrong-sign': 'Right size, wrong sign.',
  'upside-down': "That's one over the answer. Which way up should it be?",
  'as-percent': "That's 100 times too big. If you meant a percentage, put a % behind it.",
  wrong: 'Not that. Have another go.',
  'has-words': 'Only the number, please, with nothing behind it.',
  unreadable: "That doesn't read as a number. Something like 0.75, 3/4 or -2 works.",
};

let named = 0;
const idOf = (el?: HTMLElement | null): string => (el ? (el.id ||= `asked-${++named}`) : '');
/** The last thing said before the answer is the question. Someone who lands in the answer hears it from there. */
const questionIn = (step: HTMLElement) => [...step.querySelectorAll<HTMLElement>('.step-body p')].filter((p) => !p.closest('astro-island, [data-choice-option]')).at(-1);

export interface Result {
  /** What was typed, or the picked positions ("1,3"). Empty if they asked to see it. */
  answer: string;
  rating: Rating;
}

export interface Question {
  /** Back to unanswered. */
  reset(): void;
  /** Shows the right answer without asking, for a lesson finished earlier. */
  settle(): void;
  /** Opens the hint. Null when there is none, or it is no longer needed. */
  hint(): (() => void) | null;
}

export interface QuestionOptions {
  onDone: (result: Result) => void;
  /** They checked an answer, opened the hint or gave up. */
  onActivity?: () => void;
  /** Wrong tries before "Show me the answer" appears. */
  triesBeforeAnswer?: number;
  /** What a right answer counts as when the first one was wrong. */
  afterAMiss?: Rating;
}

interface Verdict {
  right: boolean;
  /** Our own text, or HTML from the build. Never anything a learner typed. */
  says: string;
  /** False when it wasn't a wrong answer, so it is not a try. */
  counts?: boolean;
}

interface Kind {
  check(): Verdict;
  /** What to send, as it stands. */
  read(): string;
  lock(locked: boolean): void;
  clear(): void;
  /** Puts the right answer in place and says it. */
  reveal(): string;
  shakes: HTMLElement;
}

/** Everything the two kinds share: feedback, the hint, giving up, moving on. */
function ask(area: HTMLElement, kind: Kind, { onDone, onActivity = () => {}, triesBeforeAnswer = 3, afterAMiss = 'hard' }: QuestionOptions) {
  const find = <T extends HTMLElement>(name: string) => area.querySelector<T>(`[data-${name}]`);
  const check = find<HTMLButtonElement>('check-button')!;
  /** Read out whenever it changes: what we say to the answer, and why that is right. */
  const said = find('said')!;
  const feedback = find('feedback')!;
  const giveUp = find('give-up')!;
  const next = find('next')!;
  const onward = find('onward')!;
  const ratings = find('ratings')!;
  const hint = find('hint');
  const hintButton = find('hint-button');
  const why = find('why');
  let tries = 0;
  /** The last wrong answer. Checking it again isn't another try. */
  let last: string | null = null;
  let settled = false;
  let result: Result = { answer: '', rating: 'again' };

  const say = (tone: '' | 'good' | 'bad', html: string) => {
    feedback.dataset.tone = tone;
    feedback.innerHTML = html;
  };
  const showHint = () => {
    if (hint) hint.hidden = false;
    if (hintButton) hintButton.hidden = true;
    onActivity();
  };
  /** They asked for it, so the page goes there, and reading it out twice would be once too many. */
  const goToHint = () => {
    find('hint-place')?.setAttribute('aria-live', 'off');
    showHint();
    hint?.focus({ preventScroll: true });
    if (hint) glideTo(hint, 'nearest');
  };
  const show = (state: 'asking' | 'settled') => {
    settled = state === 'settled';
    kind.lock(settled);
    check.hidden = settled;
    next.hidden = !settled;
    giveUp.hidden = settled || tries < triesBeforeAnswer;
    if (hintButton) hintButton.hidden = settled || !hint!.hidden;
    if (why) why.hidden = !settled;
    if (why && hint && settled) hint.hidden = true;
  };
  const finish = () => {
    show('settled');
    ratings.hidden = true;
    // Only an account has reviews to schedule.
    if (result.rating !== 'again') void isAuthed().then((yes) => (ratings.hidden = !yes));
    // A long explanation can push it off the screen.
    onward.focus({ preventScroll: true });
    glideTo(onward, 'nearest');
    onActivity();
  };

  onward.addEventListener('click', () => onDone(result));
  ratings.addEventListener('click', (e) => {
    const rating = (e.target as HTMLElement).closest<HTMLElement>('[data-rating]')?.dataset.rating;
    if (rating) onDone({ ...result, rating: rating as Rating });
  });
  hintButton?.addEventListener('click', goToHint);
  giveUp.addEventListener('click', () => {
    result = { answer: '', rating: 'again' };
    say('', kind.reveal());
    finish();
  });

  function submit() {
    if (settled) return;
    const { right, says, counts = true } = kind.check();
    if (right) {
      result = { answer: kind.read(), rating: tries > 0 ? afterAMiss : 'good' };
      say('good', says);
      celebrateCorrect(check);
      finish();
      return;
    }
    say(counts ? 'bad' : '', says);
    if (!counts) return;
    if (kind.read() !== last) tries += 1;
    last = kind.read();
    shake(kind.shakes);
    if (tries >= TRIES_BEFORE_HINT) showHint();
    show('asking');
    onActivity();
  }

  show('asking');
  return {
    submit,
    isSettled: () => settled,
    /** The learner is changing their answer, so what we said about the last one is old. */
    changed: () => !settled && say('', ''),
    question: {
      reset() {
        tries = 0;
        last = null;
        if (hint) hint.hidden = true;
        find('hint-place')?.setAttribute('aria-live', 'polite');
        said.removeAttribute('aria-live');
        kind.clear();
        say('', '');
        show('asking');
      },
      settle() {
        if (settled) return;
        // Or a lesson that was finished earlier would read all of them out when it opens.
        said.setAttribute('aria-live', 'off');
        say('', '');
        kind.reveal();
        show('settled');
      },
      hint() {
        if (!hint || !hint.hidden || settled) return null;
        return goToHint;
      },
    } satisfies Question,
  };
}

export function numberQuestion(step: HTMLElement, options: QuestionOptions): Question {
  // The question can have a widget in it, with a form of its own.
  const form = step.querySelector<HTMLFormElement>('form.ask')!;
  const input = form.querySelector<HTMLInputElement>('[data-input]')!;
  input.setAttribute('aria-describedby', idOf(questionIn(step)));
  const sign = form.querySelector<HTMLButtonElement>('[data-sign]')!;
  const replies = new Map([...form.querySelectorAll<HTMLTemplateElement>('[data-mistake]')].map((t) => [Number(t.dataset.mistake), t.innerHTML]));
  const answer = Number(step.dataset.answer);
  const target: Target = { answer, tolerance: Number(step.dataset.tolerance), percent: step.dataset.percent === 'true', mistakes: [...replies.keys()] };
  /** 124000000 is hard to read. The box takes the commas back. */
  const written = Math.abs(answer) >= 10_000 ? answer.toLocaleString('en-US') : String(answer);

  const { submit, changed, isSettled, question } = ask(
    form,
    {
      check() {
        if (!input.value.trim()) return { right: false, says: 'Type a number first.', counts: false };
        const grade = gradeNumber(input.value, target);
        if (grade === 'right') return { right: true, says: 'Right.' };
        if (grade === 'unreadable' || grade === 'has-words') return { right: false, says: DIAGNOSIS[grade], counts: false };
        const mistake = findMistake(input.value, target);
        return { right: false, says: replies.get(mistake ?? NaN) ?? DIAGNOSIS[grade], counts: grade !== 'rounded' };
      },
      read: () => input.value,
      lock: (locked) => (input.disabled = sign.hidden = locked),
      clear: () => (input.value = ''),
      reveal() {
        input.value = written;
        return `It's ${written}.`;
      },
      shakes: input,
    },
    options,
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submit();
    if (!isSettled()) input.select();
  });
  input.addEventListener('input', changed);
  // The number pad on an iPhone has no minus key.
  sign.addEventListener('click', () => {
    input.value = flipSign(input.value);
    changed();
    input.focus();
  });
  return question;
}

export function choiceQuestion(step: HTMLElement, options: QuestionOptions): Question {
  const choices = [...step.querySelectorAll<HTMLButtonElement>('[data-choice-option]')];
  const single = step.dataset.single === 'true';
  // Where only one can be right they are radio buttons: Tab goes to the group, and the arrows go through it.
  const group = step.querySelector<HTMLElement>('.step-body')!;
  group.setAttribute('role', single ? 'radiogroup' : 'group');
  group.setAttribute('aria-labelledby', idOf(questionIn(step)));
  // It belongs above the options, and in a lesson file those are part of the question's text.
  const note = step.querySelector<HTMLElement>('.ask-note');
  if (note) {
    group.setAttribute('aria-describedby', idOf(note));
    choices[0].parentElement!.insertBefore(note, choices[0]);
  }
  const state = single ? 'aria-checked' : 'aria-pressed';
  const isPicked = (c: HTMLElement) => c.getAttribute(state) === 'true';
  const isRight = (c: HTMLElement) => c.dataset.correct === 'true';
  const pick = (c: HTMLElement, on: boolean) => {
    c.setAttribute(state, String(on));
    if (single) choices.forEach((other, i) => (other.tabIndex = isPicked(other) || (i === 0 && !choices.some(isPicked)) ? 0 : -1));
  };
  const mark = (verdict: (c: HTMLElement) => 'right' | 'wrong' | '') =>
    choices.forEach((c) => {
      const now = (c.dataset.mark = verdict(c));
      // Read out after the option, for people who can't see the mark.
      c.querySelector('[data-verdict]')!.textContent = { right: ' Right.', wrong: ' Wrong.', '': '' }[now];
    });
  const check = step.querySelector<HTMLButtonElement>('[data-check-button]')!;

  const { submit, changed, question } = ask(
    step.querySelector<HTMLElement>('.ask')!,
    {
      check() {
        const picked = choices.filter(isPicked);
        if (picked.length === 0) return { right: false, says: 'Pick one first.', counts: false };
        const wrong = picked.filter((c) => !isRight(c));
        if (wrong.length > 0) {
          mark((c) => (isPicked(c) && !isRight(c) ? 'wrong' : ''));
          const reason = wrong.map((c) => c.querySelector('template')?.innerHTML).find(Boolean);
          return { right: false, says: reason ?? (single ? 'Not that one.' : 'Have another look at the marked ones.') };
        }
        if (picked.length < choices.filter(isRight).length) return { right: false, says: "Right so far, and there's more to find.", counts: false };
        mark((c) => (isRight(c) ? 'right' : ''));
        return { right: true, says: 'Right.' };
      },
      // The server compares these positions with the order in the lesson file.
      read: () => choices.flatMap((c, i) => (isPicked(c) ? [i] : [])).join(','),
      lock: (locked) => choices.forEach((c) => (c.disabled = locked)),
      clear() {
        choices.forEach((c) => pick(c, false));
        mark(() => '');
      },
      reveal() {
        choices.forEach((c) => pick(c, isRight(c)));
        mark((c) => (isRight(c) ? 'right' : ''));
        const right = choices.filter(isRight).map((c) => {
          const text = c.querySelector('.option-text')!.cloneNode(true) as HTMLElement;
          text.querySelector('[data-verdict]')!.remove();
          return text.innerHTML;
        });
        // The marks show which ones, and people who can't see those need to be told.
        return `${right.length > 1 ? 'These are the ones.' : "It's this one."}<span class="sr-only"> ${right.join(', ')}</span>`;
      },
      shakes: check,
    },
    options,
  );
  choices.forEach((choice, i) => {
    if (single) {
      choice.setAttribute('role', 'radio');
      choice.removeAttribute('aria-pressed');
    }
    choice.addEventListener('click', () => {
      const on = single || !isPicked(choice);
      if (single) choices.forEach((c) => pick(c, false));
      pick(choice, on);
      mark(() => '');
      changed();
      play('tick');
    });
    choice.addEventListener('keydown', (e) => {
      const to = single ? radioAfter(e, i, choices.length) : null;
      if (to === null) return;
      choices[to].focus();
      choices[to].click();
    });
  });
  check.addEventListener('click', submit);
  return question;
}

/** Wires up a question step, whichever kind it is. */
export function startQuestion(step: HTMLElement, options: QuestionOptions): Question | null {
  if (step.hasAttribute('data-check')) return numberQuestion(step, options);
  if (step.hasAttribute('data-choice')) return choiceQuestion(step, options);
  return null;
}
