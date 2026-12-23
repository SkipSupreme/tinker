import type { APIContext } from 'astro';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from './middleware';

const visit = (href: string) => onRequest({ url: new URL(href) } as APIContext, async () => new Response('the page')) as Promise<Response>;
afterEach(() => vi.unstubAllEnvs());

describe('middleware', () => {
  it('sends www to the address people can sign in on, page and all', async () => {
    const res = await visit('https://www.learntinker.com/lessons/dot-products/?a=1');
    expect([res.status, res.headers.get('location')]).toEqual([301, 'https://learntinker.com/lessons/dot-products/?a=1']);
  });

  it('hides the pages for working on Tinker', async () => {
    vi.stubEnv('PROD', true);
    expect((await visit('https://learntinker.com/dev/theme')).status).toBe(404);
    expect((await visit('https://learntinker.com/development')).status).toBe(200);
  });

  it.each(['https://learntinker.com/', 'https://learntinker.com/dev/theme', 'https://www.learntinker.com/'])('puts the security headers on %s', async (href) => {
    vi.stubEnv('PROD', true);
    const { headers } = await visit(href);
    expect(headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(headers.get('x-content-type-options')).toBe('nosniff');
  });
});
