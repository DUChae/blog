// 영어판이 있는 글만 모은 RSS. 한국어 RSS(/rss.xml)와 같은 형식입니다.
import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { SITE } from '../../consts';
import { getPosts, getTranslations, postSlug, postUrl, readingTime } from '../../lib/posts';

export async function GET(context: APIContext) {
  const posts = await getPosts();
  const translations = await getTranslations();
  const items = posts.flatMap((post) => {
    const en = translations.get(postSlug(post));
    if (!en) return [];
    return [
      {
        title: en.data.title,
        description: en.data.description,
        pubDate: post.data.date,
        link: `/en${postUrl(post)}`,
        categories: [post.data.category, ...post.data.tags].filter(Boolean) as string[],
        author: SITE.author,
        customData: `<language>en-US</language><minutes>${readingTime(en.body ?? '')}</minutes>`,
      },
    ];
  });

  return rss({
    title: `${SITE.title} (English)`,
    description: 'Build logs from shipping products end to end, in English.',
    site: context.site ?? SITE.url,
    items,
    customData: `<language>en-US</language>`,
    stylesheet: false,
  });
}
