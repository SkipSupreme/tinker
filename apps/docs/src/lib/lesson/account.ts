/** The parts of a lesson page that need an account. */
import { getSessionUser, onSession } from '../auth-state';
import { announce } from '../celebrate';
import { play } from '../sound';
import { ask, flush } from '../sync';
import { readyToReview } from '../words';
import { ideaArrived, read, write } from '../work';

/**
 * The learner's own one-sentence takeaway for the module. It shows above every
 * lesson in the module, and the last lesson has the box for writing it.
 */
export function mountKeyIdea(root: HTMLElement): void {
  const module = root.dataset.moduleSlug!;
  const path = `/api/modules/${encodeURIComponent(module)}/key-idea`;
  const shown = root.querySelector<HTMLElement>('[data-key-idea]')!;
  const form = root.querySelector<HTMLFormElement>('[data-key-idea-form]');
  const input = form?.querySelector('textarea');
  const button = form?.querySelector('button');
  const status = form?.querySelector<HTMLElement>('[role="status"]');

  let user: string | null = null;
  /** What they wrote. Null while we don't know, and then nobody gets an empty box that isn't empty. */
  let saved: string | null = null;
  let busy = false;

  function render(says = '') {
    shown.querySelector('[data-key-idea-text]')!.textContent = saved ?? '';
    shown.hidden = !saved;
    if (!form || !input || !button || !status) return;
    form.hidden = user === null;
    input.readOnly = busy || saved === null;
    button.textContent = saved === null && !busy ? 'Try again' : 'Save it';
    button.disabled = !busy && input.value.trim() === saved;
    button.ariaDisabled = String(busy);
    status.textContent = says;
  }

  /** What this browser has, which is there at once. */
  const here = (whose?: string) => read('idea', module, whose);
  function fill() {
    if (input && saved !== null) input.value = saved;
  }

  async function load(whose: string) {
    [busy, saved] = [true, here(whose)?.data.text ?? null];
    fill();
    render();
    // One that is still on its way goes first. The account knows which of the two is newer.
    if (here(whose)?.sent === false) await flush();
    const { status: code, said } = await ask(whose, 'GET', path);
    if (whose !== user) return;
    busy = false;
    if (code === 200 && here(whose)?.sent !== false) {
      const { text, updatedAt } = said as { text: string; updatedAt: string | null };
      ideaArrived(whose, module, text.trim(), updatedAt);
    }
    saved = here(whose)?.data.text ?? null;
    fill();
    render(saved === null ? "What you wrote here before didn't load." : '');
  }

  async function save(whose: string, text: string) {
    const before = saved;
    write('idea', module, { text, written_at: Date.now() }, whose);
    [busy, saved] = [true, text];
    render('Saving');
    await flush();
    if (whose !== user) return;
    busy = false;
    const now = here(whose);
    saved = now ? now.data.text : before;
    if (now) play('tick');
    fill();
    render(
      !now
        ? "That didn't save. Reload the page and try again."
        : !now.sent
          ? "It's safe in this browser, and goes to your account when there's a connection."
          : now.data.text !== text
            ? 'You wrote this one on another device a moment ago, so it stays.'
            : text
              ? 'Saved. It will be at the top of these lessons from now on.'
              : 'Removed.',
    );
  }

  input?.addEventListener('input', () => render());
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!user || busy) return;
    void (saved === null ? load(user) : save(user, input!.value.trim()));
  });
  // Before the server has said who this is, or the page would move under somebody who is reading.
  saved = here()?.data.text ?? null;
  render();
  onSession((now) => {
    [user, saved] = [now?.id ?? null, null];
    if (user) void load(user);
    else render();
  });
}

/** The "Save this lesson" button, which keeps a list at /me/bookmarks. */
export function mountSaveLesson(button: HTMLButtonElement, slug: string): void {
  let user: string | null = null;
  let id: string | null = null;
  let busy = false;
  const show = (note?: string) => (button.textContent = note ?? (id === null ? 'Save this lesson' : 'Saved. Remove it?'));

  onSession(async (now) => {
    [user, button.hidden] = [now?.id ?? null, true];
    if (!now) return;
    const { status, said } = await ask(now.id, 'GET', '/api/bookmarks');
    if (status !== 200 || user !== now.id) return;
    id = (said as { bookmarks: { id: string; lessonSlug: string }[] }).bookmarks.find((b) => b.lessonSlug === slug)?.id ?? null;
    show();
    button.hidden = false;
  });
  button.addEventListener('click', async () => {
    if (!user || busy) return;
    // A button that is disabled loses the focus.
    busy = true;
    button.ariaDisabled = 'true';
    const { status, said } = id === null ? await ask(user, 'POST', '/api/bookmarks', { lesson_slug: slug }) : await ask(user, 'DELETE', `/api/bookmarks/${id}`);
    busy = false;
    button.ariaDisabled = 'false';
    // Already gone is as good as removed.
    const worked = (status >= 200 && status < 300) || (id !== null && status === 404);
    if (worked) {
      id = id === null ? (said as { id: string }).id : null;
      play('tick');
    }
    show(worked ? undefined : "That didn't work. Try again?");
    announce(!worked ? button.textContent! : id === null ? 'Removed from your saved lessons.' : 'Lesson saved.');
  });
}

/** Fills in how many questions are ready to review. The link stays hidden when there are none. */
export async function showDue(link: HTMLElement): Promise<void> {
  const user = await getSessionUser();
  if (!user) return;
  const { status, said } = await ask(user.id, 'GET', '/api/me/review');
  if (status !== 200) return;
  const { due } = said as { due: number };
  link.textContent = readyToReview(due);
  link.hidden = due === 0;
}
