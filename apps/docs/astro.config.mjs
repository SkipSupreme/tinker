// @ts-check
import { defineConfig, fontProviders } from 'astro/config';

import svelte from '@astrojs/svelte';
import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { keepTogether } from './src/lib/keep-together.ts';

// Markdown and MDX have separate processor pipelines. Keep both configured so
// LaTeX braces are consumed by remark-math before MDX treats them as JSX
// expressions. This is the non-deprecated Astro 7-compatible configuration.
// Text stays as typed: the questions and page headers never pass through here,
// so changing quotes and dashes would give one page two styles.
const mathProcessor = () =>
  unified({
    smartypants: false,
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex, keepTogether],
  });

// https://astro.build/config
export default defineConfig({
  site: 'https://learntinker.com',
  // Downloaded once at build time and served from our own domain, so reading a
  // lesson sends nothing to Google and text does not jump when a font arrives.
  fonts: [
    {
      provider: fontProviders.google(),
      name: 'Inter',
      cssVariable: '--font-inter',
      weights: ['400 700'],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext', 'greek'],
      fallbacks: ['ui-sans-serif', 'system-ui', 'sans-serif'],
    },
    {
      provider: fontProviders.google(),
      name: 'Fraunces',
      cssVariable: '--font-fraunces',
      weights: ['500 800'],
      styles: ['normal', 'italic'],
      subsets: ['latin', 'latin-ext'],
      fallbacks: ['ui-serif', 'Georgia', 'serif'],
    },
    {
      provider: fontProviders.google(),
      name: 'Nunito',
      cssVariable: '--font-nunito',
      weights: [800],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['ui-sans-serif', 'system-ui', 'sans-serif'],
    },
  ],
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
      // Colors come from --astro-code-* in global.css, so they follow the theme.
      theme: 'css-variables',
      wrap: true,
    },
  },
});
