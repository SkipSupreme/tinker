import type { APIRoute } from 'astro';
import { z } from 'zod';
import { requireSession, requireCsrf, jsonError, jsonOk } from '../../../server/middleware';
import { checkRateLimit } from '../../../server/ratelimit';
import { mergeAnonProgress } from '../../../server/progress';
import { getEnv } from '../../../server/env';
import { loadLessonPlaces, withApiErrors } from '../../../server/lesson-slugs';

export const prerender = false;

// Written by lib/local-progress.ts in the browser.
const Entry = z.object({
  lesson_slug: z.string().min(1).max(200),
  first_seen_at: z.coerce.date(),
  last_seen_at: z.coerce.date(),
  view_count: z.number().int().nonnegative().default(1),
  completed_at: z.coerce.date().nullish().default(null),
});
const Body = z.object({ entries: z.array(Entry).max(200) });

export const POST: APIRoute = async ({ request }) => {
  const env = getEnv();
  const csrf = requireCsrf(request);
  if (csrf) return csrf;

  const ctx = await requireSession(request, env);
  if ('error' in ctx) return ctx.error;

  const rl = await checkRateLimit(ctx.db, `progress:merge:${ctx.session.user.id}`, {
    limit: 5,
    windowMs: 60_000,
  });
  if (!rl.allowed) return jsonError(429, 'rate_limited', 'Too many merges');

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'bad_json', 'Could not parse JSON body');
  }
  const parsed = Body.safeParse(body);
  if (!parsed.success) return jsonError(400, 'bad_request', 'Invalid payload');

  return withApiErrors('progress/merge', ctx.session.user.id, async () => {
    const places = await loadLessonPlaces();
    // A lesson that has since been renamed is skipped, not a reason to refuse the rest.
    const entries = parsed.data.entries.flatMap((e) => {
      const place = places.get(e.lesson_slug);
      if (!place) return [];
      return [{ ...place, lessonSlug: e.lesson_slug, firstSeenAt: e.first_seen_at, lastSeenAt: e.last_seen_at, viewCount: e.view_count, completedAt: e.completed_at }];
    });
    await mergeAnonProgress(ctx.db, ctx.session.user.id, entries);
    return jsonOk({ merged: entries.length });
  });
};
