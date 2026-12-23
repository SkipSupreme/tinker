/** An account on the other side of the network, for testing the pages without a server. It answers the way src/pages/api does. */
import { PlacementBody } from '../../src/lib/diagnostic/placement-body';
import { mergeLessons, type LessonRecord } from '../../src/lib/lesson-record';

export interface Asked {
  method: string;
  path: string;
  body: any;
  /** The account that the page said it was about. */
  as: string | undefined;
}
export type Reply = { status: number; body?: unknown } | 'offline';

export function makeAccount() {
  const server = {
    /** Who is signed in. */
    user: null as string | null,
    down: false,
    lessons: {} as Record<string, LessonRecord>,
    placement: null as { entry_module: string; taken_at: string } | null,
    answers: new Map<string, { step_id: string; rating: string; ago: number }>(),
    note: null as { body: string; updatedAt: string } | null,
    /** Lessons that have left the course. */
    gone: [] as string[],
    keyIdea: '',
    due: 0,
    /** Runs while a request is on its way, and can hold it up. */
    meanwhile: undefined as ((asked: Asked) => unknown) | undefined,
  };
  const reply = async (asked: Asked): Promise<Reply> => {
    await server.meanwhile?.(asked);
    const { path, body, as, method } = asked;
    if (server.down) return 'offline';
    if (path === '/api/auth/get-session') return { status: 200, body: server.user && { user: { id: server.user, email: `${server.user}@example.com` } } };
    if (path === '/api/auth/sign-out') {
      server.user = null;
      return { status: 200, body: { success: true } };
    }
    if (!server.user) return { status: 401, body: {} };
    if (as !== server.user) return { status: 412, body: {} };
    if (path === '/api/me/state') return { status: 200, body: { lessons: server.lessons, placement: server.placement } };
    if (path === '/api/me/review') return { status: 200, body: { due: server.due, retained: 0 } };
    if (path === '/api/bookmarks') return { status: 200, body: { bookmarks: [] } };
    if (path === '/api/progress') for (const { slug, ...r } of body.lessons) server.lessons[slug] = mergeLessons(r, server.lessons[slug] ?? r);
    if (path === '/api/steps/answer') server.answers.set(body.id, body);
    if (path === '/api/placement') {
      if (!PlacementBody.safeParse(body).success) return { status: 400, body: {} };
      server.placement = body;
    }
    if (path.endsWith('/key-idea')) {
      if (method === 'PUT') server.keyIdea = body.text;
      return { status: 200, body: { text: server.keyIdea } };
    }
    if (path.startsWith('/api/notes/')) {
      if (server.gone.includes(path.split('/').at(-1)!)) return { status: 404, body: {} };
      const { note } = server;
      if (method === 'GET') return { status: 200, body: note ?? { body: '', updatedAt: null } };
      if (note && note.updatedAt !== body.based_on && note.body !== body.body) return { status: 409, body: note };
      server.note = { body: body.body, updatedAt: `v${Number(note?.updatedAt.slice(1) ?? 0) + 1}` };
      return { status: 200, body: { updatedAt: server.note.updatedAt } };
    }
    return { status: 204 };
  };
  return { server, reply };
}
