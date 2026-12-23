import type { APIRoute } from 'astro';
import { z } from 'zod';
import { requireSession, requireCsrf, jsonError, jsonOk } from '../../../server/middleware';
import { checkRateLimit } from '../../../server/ratelimit';
import { recordStepAttempt } from '../../../server/steps';
import { getEnv } from '../../../server/env';
import { lessonPlace, withApiErrors } from '../../../server/lesson-slugs';
import { findQuestion, gradeAnswer } from '../../../server/step-manifest';

export const prerender = false;

const Body = z.object({
  step_id: z.string().min(1).max(300),
  answer: z.string().max(4_000),
  rating: z.enum(['again', 'hard', 'good', 'easy']).optional(),
});

export const POST: APIRoute = async ({ request }) => {
  const env = getEnv();
  const csrf = requireCsrf(request);
  if (csrf) return csrf;

  const ctx = await requireSession(request, env);
  if ('error' in ctx) return ctx.error;

  const rl = await checkRateLimit(ctx.db, `step-answer:${ctx.session.user.id}`, {
    limit: 60,
    windowMs: 60_000,
  });
  if (!rl.allowed) return jsonError(429, 'rate_limited', 'Too many submissions');

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'bad_json', 'Could not parse JSON body');
  }
  const parsed = Body.safeParse(body);
  if (!parsed.success) return jsonError(400, 'bad_request', 'Invalid payload');

  return withApiErrors('steps/answer', ctx.session.user.id, async () => {
    const { step_id: stepId, answer, rating } = parsed.data;
    const question = findQuestion(stepId);
    const place = question && (await lessonPlace(question.lessonSlug));
    if (!place) return jsonError(404, 'unknown_step', 'Unknown question');

    const r = await recordStepAttempt(ctx.db, ctx.session.user.id, {
      stepId,
      lessonSlug: question.lessonSlug,
      moduleSlug: place.moduleSlug,
      answer,
      isCorrect: gradeAnswer(question, answer),
      rating,
    });
    return jsonOk({ stepId: r.stepId, rating: r.rating, due: r.due.getTime(), state: r.state, attemptNo: r.attemptNo });
  });
};
