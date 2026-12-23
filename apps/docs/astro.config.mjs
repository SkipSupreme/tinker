// @ts-check
import { defineConfig } from 'astro/config';

import svelte from '@astrojs/svelte';
import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

// Markdown and MDX have separate processor pipelines. Keep both configured so
// LaTeX braces are consumed by remark-math before MDX treats them as JSX
// expressions. This is the non-deprecated Astro 7-compatible configuration.
const mathProcessor = () =>
  unified({
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex],
  });

// https://astro.build/config
export default defineConfig({
  site: 'https://learntinker.com',
  integrations: [
    svelte(),
    // Keep the MDX processor explicit so LaTeX is handled before MDX parses
    // `{...}` expressions. Astro 7 supports processor overrides directly.
    mdx({ processor: mathProcessor() }),
    sitemap({
      // Dev routes and auth/me/admin pages don't belong in the sitemap; they
      // either require auth, return JSON, or are internal QA fixtures.
      filter: (page) =>
        !page.includes('/dev/') &&
        !page.includes('/examples/') &&
        !page.includes('/admin') &&
        !page.includes('/api/') &&
        !page.includes('/me') &&
        !page.includes('/auth') &&
        !page.includes('/signin') &&
        !page.includes('/signup') &&
        !page.includes('/welcome'),
    }),
  ],
  adapter: cloudflare(),
  output: 'server',
  markdown: {
    processor: mathProcessor(),
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
      wrap: true,
    },
  },
});
