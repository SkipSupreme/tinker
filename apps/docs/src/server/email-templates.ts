/** Email programs ignore CSS variables, so these repeat the light values in global.css. A test keeps them the same. */
export const COLORS = { '--site-fg': '#17181a', '--site-fg-muted': '#56636a', '--site-border': '#dce5e7', '--cta': '#22c55e', '--cta-fg': '#0a1a10' } as const;

const page = (body: string) => `<!doctype html>
<html lang="en"><body style="font-family:system-ui,-apple-system,sans-serif;font-size:16px;line-height:1.6;max-width:560px;margin:auto;padding:24px;color:${COLORS['--site-fg']}">
${body}
</body></html>`;

/** `bodyHtml` must already be safe to send. */
export const dropTemplate = ({ bodyHtml, unsubUrl }: { bodyHtml: string; unsubUrl: string }) =>
  page(`${bodyHtml}
<hr style="margin:32px 0;border:none;border-top:1px solid ${COLORS['--site-border']}">
<p style="color:${COLORS['--site-fg-muted']};font-size:13px">You asked Tinker to email you about new courses. <a href="${unsubUrl}" style="color:${COLORS['--site-fg-muted']}">Unsubscribe</a></p>`);

export const resetTemplate = (link: string) =>
  page(`<p>Someone asked to reset the password for this address on Tinker. If that was you, pick a new one here.</p>
<p style="margin:28px 0"><a href="${link.replaceAll('&', '&amp;')}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:${COLORS['--cta']};color:${COLORS['--cta-fg']};font-weight:700;text-decoration:none">Pick a new password</a></p>
<p>The link works once, for the next hour.</p>
<p style="color:${COLORS['--site-fg-muted']}">If it wasn't you, you can ignore this. Your password has not changed.</p>`);

export const resetText = (link: string) => `Someone asked to reset the password for this address on Tinker. If that was you, pick a new one here:

${link}

The link works once, for the next hour. If it wasn't you, you can ignore this. Your password has not changed.
`;
