// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';

// https://astro.build/config
export default defineConfig({
  site: 'https://jishnurajendran.github.io',
  integrations: [
    mdx(),
    sitemap({
      // /styleguide is a spec'd internal verification page, not a public
      // deliverable — keep the route working but keep it out of search.
      filter: (page) => !page.endsWith('/styleguide/'),
    }),
  ],
  markdown: {
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex],
    shikiConfig: {
      // Task 7: 'css-variables' theme emits --shiki-* custom properties
      // instead of hardcoded per-token hex colors, so code blocks can be
      // wired to the --code-* token ramp in tokens.css (Constraint 1: no
      // hardcoded colors). The mapping from --shiki-* to --code-* lives in
      // src/components/post/CodeBlockTheme.css (Task 7-owned).
      theme: 'css-variables',
    },
  },
});
