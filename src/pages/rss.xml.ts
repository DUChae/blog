import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { SITE } from '../consts';
import { getPosts, postUrl, readingTime } from '../lib/posts';

export async function GET(context: APIContext) {
  const posts = await getPosts();

  return rss({
    title: SITE.title,
    description: SITE.description,
    site: context.site ?? SITE.url,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.date,
      link: postUrl(post),
      categories: [post.data.category, ...post.data.tags].filter(Boolean) as string[],
      author: SITE.author,
      customData: `<language>ko-KR</language><minutes>${readingTime(post.body ?? '')}</minutes>`,
    })),
    customData: `<language>ko-KR</language>`,
    stylesheet: false,
  });
}
