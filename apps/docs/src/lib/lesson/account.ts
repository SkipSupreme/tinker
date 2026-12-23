/** The parts of a lesson page that need an account. */
import { getSessionUser, onSession } from '../auth-state';
import { play } from '../sound';
import { ask } from '../sync';
import { readyToReview } from '../words';

/**
 * The learner's own one-sentence takeaway for the module. It shows above every
 * lesson in the module, and the last lesson has the box for writing it.
 */
export function mountKeyIdea(root: HTMLElement): void {
  const path = `/api/modules/${encodeURIComponent(root.dataset.moduleSlug!)}/key-idea`;
  const shown = root.querySelector<HTMLElement>('[data-key-idea]')!;
  const form = root.querySelector<HTMLFormElement>('[data-key-idea-form]');
  const input = form?.querySelector('textarea');
  const button = form?.querySelector('button');
  const status = form?.querySelector<HTMLElement>('[role="status"]');

  let user: string | null = null;
  /** What the account has. Null while we don't know, and then nobody gets an empty box that isn't empty. */
  let saved: string | null = null;
  let busy = false;

  function render(says = '') {
    shown.querySelector('[data-key-idea-text]')!.textContent = saved ?? '';
    shown.hidden = !saved;
    if (!form || !input || !button || !status) return;
    form.hidden = user === null;
    input.readOnly = busy || saved === null;
    button.textContent = saved === null && !busy ? 'Try again' : 'Save it';
    button.disabled = busy || (saved !== null && ['', saved].includes(input.value.trim()));
    status.textContent = says;
  }

  async function load(whose: string) {
    [busy, saved] = [true, null];
    render();
    const { status: code, said } = await ask(whose, 'GET', path);
    if (whose !== user) return;
    busy = false;
    if (code === 200) saved = (said as { text: string }).text.trim();
    if (input && saved !== null) input.value = saved;
    render(code === 200 ? '' : "We couldn't get what you wrote here before.");
  }

  async function save(whose: string, text: string) {
    busy = true;
    render('Saving');
    const { status: code } = await ask(whose, 'PUT', path, { text });
    if (whose !== user) return;
    busy = false;
    if (code === 200) {
      saved = text;
      play('tick');
    }
    render(code === 200 ? 'Saved. It will be at the top of these lessons from now on.' : "That didn't save. Check your connection and try again.");
  }

  input?.addEventListener('input', () => render());
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!user || busy) return;
    void (saved === null ? load(user) : save(user, input!.value.trim()));
  });
  onSession((now) => {
    [user, saved] = [now?.id ?? null, null];
    render();
    if (user) void load(user);
  });
}

/** The "Save this lesson" button, which keeps a list at /me/bookmarks. */
export function mountSaveLesson(button: HTMLButtonElement, slug: string): void {
  let user: string | null = null;
  let id: string | null = null;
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
    if (!user) return;
    button.disabled = true;
    const { status, said } = id === null ? await ask(user, 'POST', '/api/bookmarks', { lesson_slug: slug }) : await ask(user, 'DELETE', `/api/bookmarks/${id}`);
    button.disabled = false;
    // Already gone is as good as removed.
    const worked = (status >= 200 && status < 300) || (id !== null && status === 404);
    if (!worked) return void show("That didn't work. Try again?");
    id = id === null ? (said as { id: string }).id : null;
    show();
    play('tick');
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
