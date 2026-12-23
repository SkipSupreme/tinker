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
import { nameOptions } from './src/lib/speak.ts';

// Markdown and MDX have separate processor pipelines. Keep both configured so
// LaTeX braces are consumed by remark-math before MDX treats them as JSX
// expressions. This is the non-deprecated Astro 7-compatible configuration.
// Text stays as typed: the questions and page headers never pass through here,
// so changing quotes and dashes would give one page two styles.
const mathProcessor = () =>
  unified({
    smartypants: false,
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex, keepTogether, nameOptions],
  });

// https://astro.build/config
export default defineConfig({
  site: 'https://learntinker.com',
  // A page's styles come with it, so nothing waits for a second trip to the server.
  build: { inlineStylesheets: 'always' },
  // Downloaded once at build time and served from our own domain, so reading a
  // lesson sends nothing to Google. Until a font arrives, another one stands in
  // that takes up the same room, so the text doesn't jump.
  fonts: [
    // Two entries, because Astro fits the stand-in to the first file it gets, and
    // letters that are mostly Latin should fit best. It serves them as one family.
    {
      provider: fontProviders.google(),
      name: 'Inter',
      cssVariable: '--font-inter',
      weights: ['400 700'],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['ui-sans-serif', 'system-ui', 'sans-serif'],
    },
    {
      provider: fontProviders.google(),
      name: 'Inter',
      cssVariable: '--font-inter',
      weights: ['400 700'],
      styles: ['normal'],
      subsets: ['latin-ext', 'greek'],
      fallbacks: ['ui-sans-serif', 'system-ui', 'sans-serif'],
    },
    {
      provider: fontProviders.google(),
      name: 'Fraunces',
      cssVariable: '--font-fraunces',
      weights: ['500 800'],
      styles: ['normal', 'italic'],
      subsets: ['latin', 'latin-ext'],
      // Astro measures the thinnest cut, and headings are bold. global.css has a stand-in that fits those.
      optimizedFallbacks: false,
      fallbacks: ['Times for Fraunces', 'ui-serif', 'Georgia', 'serif'],
    },
    {
      provider: fontProviders.google(),
      name: 'Nunito',
      cssVariable: '--font-nunito',
      weights: [800],
      styles: ['normal'],
      subsets: ['latin'],
      // It only ever writes the name of the site.
      options: { experimental: { glyphs: ['Tinker'] } },
      fallbacks: ['ui-sans-serif', 'system-ui', 'sans-serif'],
    },
  ],
  integrations: [
    svelte(),
    // Keep the MDX processor explicit so LaTeX is handled before MDX parses
    // `{...}` expressions. Astro 7 supports processor overrides directly.
    mdx({ processor: mathProcessor() }),
    sitemap({
      // Everything else is about one person or for one person. scripts/finish-build.mjs checks the list.
      filter(page) {
        const { pathname } = new URL(page);
        return pathname === '/' || pathname === '/diagnostic/' || pathname.startsWith('/lessons/');
      },
    }),
  ],
  // Pictures are made ahead of time, so nobody can ask the Worker to resize one.
  adapter: cloudflare({ imageService: 'passthrough' }),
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
