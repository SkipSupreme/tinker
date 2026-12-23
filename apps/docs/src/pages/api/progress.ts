import type { APIRoute } from 'astro';
import { z } from 'zod';
import { MOST_STEPS, type LessonRecord } from '../../lib/lesson-record';
import { getEnv } from '../../server/env';
import { loadLessonPlaces, withApiErrors } from '../../server/lesson-slugs';
import { jsonError, jsonOk, requireCsrf, requireSession } from '../../server/middleware';
import { mergeProgress } from '../../server/progress';
import { checkRateLimit } from '../../server/ratelimit';

export const prerender = false;

const Time = z.number().int().min(0).max(8.64e15);
const Lesson = z.object({
  slug: z.string().max(200),
  firstSeen: Time,
  lastSeen: Time,
  finished: Time.nullable(),
  restarts: z.number().int().min(0).max(1e6),
  // Whatever comes in stays in the account, so there is a limit to it.
  steps: z.array(z.string().min(1).max(200)).max(MOST_STEPS),
  guest: z.literal(true).optional(),
}) satisfies z.ZodType<LessonRecord & { slug: string }>;
const Body = z.object({ lessons: z.array(z.unknown()).max(200) });

/**
 * What lib/sync.ts sends: everything a browser knows about some lessons. Sending it
 * twice changes nothing. The answer names the lessons it couldn't read, so that the
 * browser holds on to those.
 */
export const POST: APIRoute = async ({ request }) => {
  const env = getEnv();
  const csrf = requireCsrf(request);
  if (csrf) return csrf;

  const ctx = await requireSession(request, env);
  if ('error' in ctx) return ctx.error;
  const userId = ctx.session.user.id;

  const rl = await checkRateLimit(ctx.db, `progress:${userId}`, 240);
  if (!rl.allowed) return jsonError(429, 'rate_limited', 'Too many requests');

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, 'bad_request', 'Invalid payload');

  return withApiErrors('progress', userId, async () => {
    const places = await loadLessonPlaces();
    const misread: string[] = [];
    // One it can't read, or a lesson that is gone, is no reason to refuse the others.
    const lessons = parsed.data.lessons.flatMap((raw) => {
      const lesson = Lesson.safeParse(raw);
      if (!lesson.success) {
        const slug = (raw as { slug?: unknown } | null)?.slug;
        if (typeof slug === 'string' && places.has(slug)) misread.push(slug);
        return [];
      }
      const place = places.get(lesson.data.slug);
      if (!place) return [];
      const { slug, ...record } = lesson.data;
      return [{ ...place, lessonSlug: slug, record }];
    });
    if (misread.length) console.error(`[api progress] user=${userId} sent something unreadable about`, misread.join(', '));
    await mergeProgress(ctx.db, userId, lessons);
    return jsonOk({ misread });
  });
};
