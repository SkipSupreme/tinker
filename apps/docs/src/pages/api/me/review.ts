import type { APIRoute } from 'astro';
import { requireSession, jsonOk } from '../../../server/middleware';
import { countRetainedSkills, getDueQuestions } from '../../../server/steps';
import { getEnv } from '../../../server/env';
import { withApiErrors } from '../../../server/lesson-slugs';

export const prerender = false;

/** Two numbers for prerendered pages: questions ready to review, and skills retained. */
export const GET: APIRoute = async ({ request }) => {
  const ctx = await requireSession(request, getEnv());
  if ('error' in ctx) return ctx.error;
  return withApiErrors('me/review', ctx.session.user.id, async () => {
    const userId = ctx.session.user.id;
    const [due, retained] = await Promise.all([getDueQuestions(ctx.db, userId), countRetainedSkills(ctx.db, userId)]);
    return jsonOk({ due: due.length, retained });
  });
};
