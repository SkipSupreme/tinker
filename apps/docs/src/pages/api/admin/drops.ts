import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { requireCsrf, jsonError, jsonOk } from '../../../server/middleware';
import { checkRateLimit } from '../../../server/ratelimit';
import { requireAdmin } from '../../../server/admin';
import { user as userTbl, userProfile, emailDrop } from '../../../server/schema';
import { ResendError, sendDropEmail, signUnsubscribeToken } from '../../../server/email';
import { sanitizeEmailHtml } from '../../../server/sanitize-html';
import { getEnv } from '../../../server/env';
import { withApiErrors } from '../../../server/lesson-slugs';

export const prerender = false;

const Body = z.object({
  /** The page makes one up for every new text. The same id again is another try at the same email. */
  id: z.uuid(),
  subject: z.string().min(1).max(200),
  body_html: z.string().min(1).max(100_000),
  test_only: z.boolean().default(false),
});

/**
 * Sends an email about a new course. When it fails halfway, or nobody hears the
 * answer, sending it again finishes the job: Resend knows who has it already.
 */
export const POST: APIRoute = async ({ request }) => {
  const env = getEnv();
  const csrf = requireCsrf(request);
  if (csrf) return csrf;

  const guard = await requireAdmin(request, env);
  if (!guard.ok) return guard.response;
  const { db, userId: adminId, email: adminEmail } = guard;

  // Even a stolen admin session can't send these in a loop.
  const rl = await checkRateLimit(db, `admin:drops:${adminId}`, 5);
  if (!rl.allowed) return jsonError(429, 'rate_limited', 'Wait a minute, then send it again.');

  const { RESEND_API_KEY: resend, UNSUBSCRIBE_HMAC_SECRET: secret } = env;
  if (!resend) return jsonError(503, 'no_resend', 'RESEND_API_KEY is not set.');
  if (!secret) return jsonError(503, 'no_hmac', 'UNSUBSCRIBE_HMAC_SECRET is not set.');

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, 'bad_request', 'It needs a subject and a body.');
  const { id, subject, body_html: bodyHtml, test_only: testOnly } = parsed.data;

  return withApiErrors('admin/drops', adminId, async () => {
    const audience = testOnly
      ? [{ userId: adminId, email: adminEmail }]
      : await db
          .select({ userId: userTbl.id, email: userTbl.email })
          .from(userTbl)
          .innerJoin(userProfile, eq(userProfile.userId, userTbl.id))
          .where(eq(userProfile.marketingOptIn, true));

    // No scripts or javascript: links, even from an admin. See sanitize-html.ts.
    const row = { id, subject, bodyMd: sanitizeEmailHtml(bodyHtml), targetCount: audience.length, sentCount: 0, sentAt: new Date(), sentByUserId: adminId };
    await db.insert(emailDrop).values(row).onConflictDoNothing();
    // On a second try this is the first one's text, which is what some people have by now.
    const drop = (await db.select().from(emailDrop).where(eq(emailDrop.id, id)).get()) ?? row;

    let accepted = 0;
    const failures: string[] = [];
    for (const [i, recipient] of audience.entries()) {
      try {
        const token = await signUnsubscribeToken(recipient.userId, secret, drop.sentAt);
        const unsubUrl = `${env.PUBLIC_SITE_URL}/unsubscribe?token=${encodeURIComponent(token)}`;
        await sendDropEmail(resend, recipient.email, drop.subject, drop.bodyMd, unsubUrl, `${id}/${recipient.userId}`);
        accepted += 1;
      } catch (e) {
        // By number, so that a stolen admin session can't collect addresses here.
        failures.push(`Number ${i + 1}: ${e instanceof ResendError ? e.status : 'no answer'}`);
      }
    }
    await db.update(emailDrop).set({ targetCount: audience.length, sentCount: accepted }).where(eq(emailDrop.id, id));
    return jsonOk({ target_count: audience.length, accepted_count: accepted, failures: failures.slice(0, 10) });
  });
};
