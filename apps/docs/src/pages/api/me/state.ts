import type { APIRoute } from 'astro';
import { COURSE } from '../../../lib/course-id';
import { getEnv } from '../../../server/env';
import { withApiErrors } from '../../../server/lesson-slugs';
import { jsonError, jsonOk, requireSession } from '../../../server/middleware';
import { getPlacement } from '../../../server/placement';
import { getProgress } from '../../../server/progress';
import { checkRateLimit } from '../../../server/ratelimit';

export const prerender = false;

/** Everything the account knows about where someone is in the course. */
export const GET: APIRoute = async ({ request }) => {
  const ctx = await requireSession(request, getEnv());
  if ('error' in ctx) return ctx.error;
  const userId = ctx.session.user.id;

  const rl = await checkRateLimit(ctx.db, `me:state:${userId}`, 120);
  if (!rl.allowed) return jsonError(429, 'rate_limited', 'Too many requests');

  return withApiErrors('me/state', userId, async () => {
    const [lessons, placement] = await Promise.all([getProgress(ctx.db, userId), getPlacement(ctx.db, userId, COURSE)]);
    return jsonOk({ lessons, placement: placement && { entry_module: placement.entryModule, taken_at: placement.takenAt.toISOString() } });
  });
};
