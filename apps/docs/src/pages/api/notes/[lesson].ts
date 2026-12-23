import type { APIRoute } from 'astro';
import { z } from 'zod';
import { requireSession, requireCsrf, jsonError, jsonOk } from '../../../server/middleware';
import { checkRateLimit } from '../../../server/ratelimit';
import { getNote, NOTE_MAX_LENGTH, saveNote } from '../../../server/notes';
import { getEnv } from '../../../server/env';
import { isKnownLesson, withApiErrors } from '../../../server/lesson-slugs';

export const prerender = false;

const Body = z.object({
  body: z.string(),
  /** The `updatedAt` of the version they started from. Null if there was none. */
  based_on: z.coerce.date().nullable(),
});

/** Saves a note, or answers 409 with the newer one that would have been lost. */
export const PUT: APIRoute = async ({ request, params }) => {
  const env = getEnv();
  const csrf = requireCsrf(request);
  if (csrf) return csrf;

  const ctx = await requireSession(request, env);
  if ('error' in ctx) return ctx.error;

  const lessonSlug = params.lesson;
  if (!lessonSlug || lessonSlug.length > 200) {
    return jsonError(400, 'bad_request', 'Missing or invalid lesson slug');
  }
  if (!(await isKnownLesson(lessonSlug))) {
    return jsonError(404, 'unknown_lesson', 'Unknown lesson slug');
  }

  const rl = await checkRateLimit(ctx.db, `notes:${ctx.session.user.id}`, 120);
  if (!rl.allowed) return jsonError(429, 'rate_limited', 'Too many requests');

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, 'bad_request', 'Invalid payload');
  if (parsed.data.body.length > NOTE_MAX_LENGTH) return jsonError(413, 'too_large', `A note can be ${NOTE_MAX_LENGTH} characters long`);

  return withApiErrors('notes/put', ctx.session.user.id, async () => {
    const r = await saveNote(ctx.db, ctx.session.user.id, lessonSlug, parsed.data.body, parsed.data.based_on);
    if (r.saved) return jsonOk({ updatedAt: r.updatedAt.toISOString() });
    return jsonOk({ body: r.current.body, updatedAt: r.current.updatedAt.toISOString() }, 409);
  });
};

export const GET: APIRoute = async ({ request, params }) => {
  const env = getEnv();
  const ctx = await requireSession(request, env);
  if ('error' in ctx) return ctx.error;
  const lessonSlug = params.lesson;
  if (!lessonSlug) return jsonError(400, 'bad_request', 'Missing lesson slug');
  return withApiErrors('notes/get', ctx.session.user.id, async () => {
    const r = await getNote(ctx.db, ctx.session.user.id, lessonSlug);
    return jsonOk({ body: r?.body ?? '', updatedAt: r?.updatedAt?.toISOString() ?? null });
  });
};
