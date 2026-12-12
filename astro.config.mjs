import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import rehypeSlug from 'rehype-slug';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';

import { SITE } from './src/consts.ts';
import { remarkMermaid, rehypeDemoteH1, rehypeLazyImages, rehypeTableWrap } from './plugins/markdown.mjs';

// https://astro.build/config
export default defineConfig({
  site: SITE.url,
  integrations: [
    sitemap({
      // 검색·404 는 색인 대상이 아닙니다. 영어 글은 한국어 글과 hreflang 으로 묶어 알립니다.
      filter: (page) => !page.includes('/404') && !page.includes('/search'),
      i18n: {
        defaultLocale: 'ko',
        locales: { ko: 'ko-KR', en: 'en-US' },
        routing: { prefixDefaultLocale: false },
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
  markdown: {
    // 라이트/다크 두 가지 테마로 코드를 칠하고, CSS 변수로 전환합니다.
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark-dimmed' },
      wrap: false,
    },
    remarkPlugins: [remarkMermaid],
    rehypePlugins: [
      rehypeDemoteH1,
      rehypeLazyImages,
      rehypeSlug,
      [rehypeAutolinkHeadings, { behavior: 'wrap', properties: { className: ['heading-anchor'] } }],
      rehypeTableWrap,
    ],
  },
});
