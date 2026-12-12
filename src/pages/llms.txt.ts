// AI 검색엔진이 읽을 수 있게 사이트 소개와 글 목록을 llms.txt 형식으로 내보내는 엔드포인트
import type { APIContext } from 'astro';
import { SITE } from '../consts';
import { getPosts, getTranslations, postSlug, postUrl } from '../lib/posts';

export async function GET(context: APIContext) {
  const site = context.site ?? new URL(SITE.url);
  const posts = await getPosts();
  const translations = await getTranslations();

  const lines = [
    `# ${SITE.title}`,
    '',
    `> ${SITE.description}`,
    '',
    `- 작성자: ${SITE.author} (${SITE.role}), ${SITE.github}`,
    `- RSS: ${new URL('/rss.xml', site).href}`,
    '',
    '## Posts',
    '',
    ...posts.map((post) => {
      // 동기화된 글 중 제목·설명에 줄바꿈이 섞인 글이 있어 한 줄로 합칩니다.
      const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();
      const title = oneLine(post.data.title);
      const description = oneLine(post.data.description);
      const url = new URL(postUrl(post), site).href;
      return description ? `- [${title}](${url}): ${description}` : `- [${title}](${url})`;
    }),
    '',
    '## Posts (English)',
    '',
    ...posts.flatMap((post) => {
      const en = translations.get(postSlug(post));
      if (!en) return [];
      const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();
      const url = new URL(`/en${postUrl(post)}`, site).href;
      const description = oneLine(en.data.description);
      return [description ? `- [${oneLine(en.data.title)}](${url}): ${description}` : `- [${oneLine(en.data.title)}](${url})`];
    }),
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
