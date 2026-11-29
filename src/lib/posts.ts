import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'blog'>;

const isProd = import.meta.env.PROD;

/** 발행일 내림차순 글 목록. 초안은 운영 빌드에서 제외합니다. */
export async function getPosts(): Promise<Post[]> {
  const posts = await getCollection('blog', ({ data }) => (isProd ? !data.draft : true));
  return posts.sort((a, b) => {
    const diff = b.data.date.getTime() - a.data.date.getTime();
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });
}

export function postUrl(post: Post): string {
  return `/blog/${post.id}/`;
}

const dateFormatter = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'Asia/Seoul',
});

export function formatDate(date: Date): string {
  return dateFormatter.format(date);
}

export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** 한글 기준 읽기 시간(분). 코드 블록은 빼고 센다. */
export function readingTime(body: string): number {
  const text = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/<[^>]+>/g, ' ');
  const chars = text.replace(/\s/g, '').length;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round((chars + words) / 550));
  return minutes;
}

/** 목차용 헤딩만 추린다. */
export function tocItems(headings: { depth: number; slug: string; text: string }[]) {
  return headings.filter((h) => h.depth === 2 || h.depth === 3);
}
