/** The parts of a lesson page that need an account. */
import { isAuthed } from '../auth-state';
import { play } from '../sound';

/**
 * The learner's own one-sentence takeaway for the module. It shows above every
 * lesson in the module, and the last lesson has the box for writing it.
 */
export async function mountKeyIdea(root: HTMLElement): Promise<void> {
  if (!(await isAuthed())) return;
  const url = `/api/modules/${encodeURIComponent(root.dataset.moduleSlug!)}/key-idea`;
  const shown = root.querySelector<HTMLElement>('[data-key-idea]')!;
  const form = root.querySelector<HTMLFormElement>('[data-key-idea-form]');

  let saved = '';
  const show = (text: string) => {
    saved = text;
    shown.querySelector('[data-key-idea-text]')!.textContent = text;
    shown.hidden = text === '';
  };
  try {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (res.ok) show((((await res.json()) as { text?: string }).text ?? '').trim());
  } catch {
    /* offline: the lesson works without it */
  }
  if (!form) return;

  const input = form.querySelector('textarea')!;
  const button = form.querySelector('button')!;
  const status = form.querySelector<HTMLElement>('[role="status"]')!;
  const refresh = () => (button.disabled = !input.value.trim() || input.value.trim() === saved);
  input.value = saved;
  form.hidden = false;
  refresh();
  input.addEventListener('input', () => {
    status.textContent = '';
    refresh();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    button.disabled = true;
    try {
      const res = await fetch(url, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) throw new Error(String(res.status));
      show(text);
      status.textContent = 'Saved. It will be at the top of these lessons from now on.';
      play('tick');
    } catch {
      status.textContent = "That didn't save. Check your connection and try again.";
    }
    refresh();
  });
}

/** The "Save this lesson" button, which keeps a list at /me/bookmarks. */
export async function mountSaveLesson(button: HTMLButtonElement, slug: string): Promise<void> {
  if (!(await isAuthed())) return;
  let id: string | null = null;
  const show = (note?: string) => {
    button.setAttribute('aria-pressed', String(id !== null));
    button.textContent = note ?? (id === null ? 'Save this lesson' : 'Saved. Remove it?');
  };
  const send = (path: string, init?: RequestInit) =>
    fetch(`/api/bookmarks${path}`, { credentials: 'same-origin', headers: { 'content-type': 'application/json' }, ...init });
  try {
    const res = await send('');
    if (!res.ok) return;
    const { bookmarks } = (await res.json()) as { bookmarks: { id: string; lessonSlug: string }[] };
    id = bookmarks.find((b) => b.lessonSlug === slug)?.id ?? null;
  } catch {
    return;
  }
  show();
  button.hidden = false;
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      const res = id === null ? await send('', { method: 'POST', body: JSON.stringify({ lesson_slug: slug }) }) : await send(`/${id}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 404) throw new Error(String(res.status));
      id = id === null ? ((await res.json()) as { id: string }).id : null;
      show();
      play('tick');
    } catch {
      show("That didn't work. Try again?");
    }
    button.disabled = false;
  });
}

/** Fills in how many questions are ready to review, on the end-of-lesson card. */
export async function showDue(link: HTMLElement): Promise<void> {
  if (!(await isAuthed())) return;
  try {
    const res = await fetch('/api/me/review', { credentials: 'same-origin' });
    if (!res.ok) return;
    const { due } = (await res.json()) as { due: number };
    if (due === 0) return;
    link.textContent = due === 1 ? 'One question is ready to review' : `${due} questions are ready to review`;
    link.hidden = false;
  } catch {
    /* offline */
  }
}
