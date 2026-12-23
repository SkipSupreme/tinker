import type { APIRoute } from 'astro';
import { z } from 'zod';
import { LONGEST_ANSWER } from '../../../lib/answer';
import { getEnv } from '../../../server/env';
import { lessonPlace, withApiErrors } from '../../../server/lesson-slugs';
import { jsonError, requireCsrf, requireSession } from '../../../server/middleware';
import { checkRateLimit } from '../../../server/ratelimit';
import { findQuestion, gradeAnswer } from '../../../server/step-manifest';
import { namesOf, recordAnswer } from '../../../server/steps';

export const prerender = false;

const Body = z.object({
  id: z.string().min(8).max(350),
  step_id: z.string().min(1).max(300),
  answer: z.string().max(LONGEST_ANSWER),
  rating: z.enum(['again', 'hard', 'good', 'easy']),
  /** How long ago they answered, in ms. */
  ago: z.number().int().min(0).max(8.64e15),
  review: z.boolean(),
});

/** One answer, from a lesson or from the review page. Sending it twice records it once. */
export const POST: APIRoute = async ({ request }) => {
  const env = getEnv();
  const csrf = requireCsrf(request);
  if (csrf) return csrf;

  const ctx = await requireSession(request, env);
  if ('error' in ctx) return ctx.error;
  const userId = ctx.session.user.id;

  // Someone who did half the course before making an account has hundreds of these to send.
  const rl = await checkRateLimit(ctx.db, `step-answer:${userId}`, 300);
  if (!rl.allowed) return jsonError(429, 'rate_limited', 'Too many submissions');

  const body = (await request.json().catch(() => null)) as { is_correct?: unknown } | null;
  const parsed = Body.safeParse(body);
  if (!parsed.success) {
    // A page from before December 2026 that is still open. It keeps what gets a 503, and lib/old-work.ts finds it there.
    if (typeof body?.is_correct === 'boolean') return jsonError(503, 'old_page', 'This page is from an older version of the site');
    return jsonError(400, 'bad_request', 'Invalid payload');
  }

  return withApiErrors('steps/answer', userId, async () => {
    const { id, step_id: stepId, answer, rating, ago, review } = parsed.data;
    // It can have waited in a browser since before the question was renamed.
    const question = findQuestion(stepId) ?? findQuestion((await namesOf(ctx.db, stepId))[0]);
    const place = question && (await lessonPlace(question.lessonSlug));
    if (!place) return jsonError(404, 'unknown_step', 'Unknown question');

    await recordAnswer(ctx.db, userId, {
      id,
      stepId,
      lessonSlug: question.lessonSlug,
      moduleSlug: place.moduleSlug,
      answer,
      isCorrect: gradeAnswer(question, answer),
      rating,
      answeredAt: new Date(Date.now() - ago),
      review,
    });
    return new Response(null, { status: 204 });
  });
};
