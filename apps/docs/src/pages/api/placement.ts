import type { APIRoute } from 'astro';
import { requireSession, requireCsrf, jsonError } from '../../server/middleware';
import { checkRateLimit } from '../../server/ratelimit';
import { upsertPlacement } from '../../server/placement';
import { loadModuleOrder } from '../../server/module-order';
import { PlacementBody } from '../../lib/diagnostic/placement-body';
import { getEnv } from '../../server/env';
import { withApiErrors } from '../../server/lesson-slugs';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const env = getEnv();
  const csrf = requireCsrf(request);
  if (csrf) return csrf;

  const ctx = await requireSession(request, env);
  if ('error' in ctx) return ctx.error;

  const rl = await checkRateLimit(ctx.db, `placement:${ctx.session.user.id}`, 10);
  if (!rl.allowed) return jsonError(429, 'rate_limited', 'Too many requests');

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, 'bad_json', 'Could not parse JSON body');
  }
  const parsed = PlacementBody.safeParse(body);
  if (!parsed.success) return jsonError(400, 'bad_request', 'Invalid payload');

  // Don't trust a client-supplied module slug: it must be a real module.
  const order = await loadModuleOrder();
  if (!order.has(parsed.data.entry_module)) {
    return jsonError(400, 'unknown_module', 'Unknown entry module');
  }

  return withApiErrors('placement/post', ctx.session.user.id, async () => {
    const takenAt = parsed.data.taken_at ? new Date(parsed.data.taken_at) : undefined;
    await upsertPlacement(ctx.db, ctx.session.user.id, {
      courseSlug: parsed.data.course_slug,
      entryModule: parsed.data.entry_module,
      entryLevel: parsed.data.entry_level,
      strandScores: JSON.stringify({
        strands: parsed.data.strands,
        frontier: parsed.data.frontier,
      }),
      itemsAnswered: parsed.data.items_answered,
      takenAt: takenAt && !isNaN(takenAt.getTime()) ? takenAt : undefined,
    });
    return new Response(null, { status: 204 });
  });
};
