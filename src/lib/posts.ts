import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'blog'>;
export type PostEn = CollectionEntry<'blogEn'>;

const isProd = import.meta.env.PROD;

/**
 * 글의 URL 조각(slug).
 * 글은 `src/content/blog/<카테고리>/<slug>.md` 에 있으므로 glob 로더의 `post.id` 는
 * `프론트엔드/closure` 처럼 폴더가 붙습니다. URL 은 폴더 없이 `/blog/<slug>/` 로
 * 유지하기 위해 id 의 마지막 조각만 씁니다.
 */
export function postSlug(post: Post): string {
  return post.id.split('/').pop() || post.id;
}

/** 발행일 내림차순 글 목록. 초안은 운영 빌드에서 제외합니다. */
export async function getPosts(): Promise<Post[]> {
  const posts = await getCollection('blog', ({ data }) => (isProd ? !data.draft : true));
  assertUniqueSlugs(posts);
  return posts.sort((a, b) => {
    const diff = b.data.date.getTime() - a.data.date.getTime();
    if (diff !== 0) return diff;
    // 같은 날 같은 시리즈 글은 뒤 편이 위로 (최신순 목록과 같은 방향)
    if (a.data.series && a.data.series === b.data.series) {
      const order = (b.data.seriesOrder ?? 0) - (a.data.seriesOrder ?? 0);
      if (order !== 0) return order;
    }
    return postSlug(a).localeCompare(postSlug(b));
  });
}

/** 폴더가 달라도 slug 가 같으면 URL 이 겹치므로 빌드를 멈추고 알립니다. */
function assertUniqueSlugs(posts: Post[]): void {
  const seen = new Map<string, string>();
  const clashes: string[] = [];
  for (const post of posts) {
    const slug = postSlug(post);
    const previous = seen.get(slug);
    if (previous) clashes.push(`${slug} (${previous} ↔ ${post.id})`);
    else seen.set(slug, post.id);
  }
  if (clashes.length > 0) {
    throw new Error(`slug 가 겹치는 글을 찾았습니다:\n- ${clashes.join('\n- ')}`);
  }
}

export function postUrl(post: Post): string {
  return `/blog/${postSlug(post)}/`;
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

/** EN 모드에서 쓰는 같은 날짜의 영문 표기 (Nov 29, 2026). */
const dateFormatterEn = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'Asia/Seoul',
});

export function formatDateEn(date: Date): string {
  return dateFormatterEn.format(date);
}

/** 목록 왼쪽 레일에 쓰는 짧은 날짜 (2026.11.27). */
const shortFormatter = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Seoul',
});

export function formatDateShort(date: Date): string {
  const parts = shortFormatter.formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}.${get('month')}.${get('day')}`;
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

/* ── 카테고리 ───────────────────────────────────────────── */

/** 칩 순서를 정하는 기본 목록. 여기에 없는 카테고리도 글에 있으면 뒤에 붙습니다. */
export const CANONICAL_CATEGORIES = [
  '프론트엔드',
  '백엔드',
  'CS·알고리즘',
  'AI·도구',
  '트러블슈팅·회고',
];

export interface CategoryCount {
  name: string;
  count: number;
}

/** 글에 실제로 쓰인 카테고리와 글 수 (기본 목록 순서 우선). */
export function categoryList(posts: Post[]): CategoryCount[] {
  const counts = new Map<string, number>();
  for (const post of posts) {
    const name = post.data.category?.trim();
    if (!name) continue;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }

  const rank = (name: string) => {
    const index = CANONICAL_CATEGORIES.indexOf(name);
    return index === -1 ? CANONICAL_CATEGORIES.length : index;
  };

  return [...counts.entries()]
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0], 'ko'))
    .map(([name, count]) => ({ name, count }));
}

/* ── 시리즈 ─────────────────────────────────────────────── */

function sortSeries(posts: Post[]): Post[] {
  return [...posts].sort((a, b) => {
    const orderA = a.data.seriesOrder ?? Number.MAX_SAFE_INTEGER;
    const orderB = b.data.seriesOrder ?? Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    return a.data.date.getTime() - b.data.date.getTime();
  });
}

export interface SeriesGroup {
  name: string;
  posts: Post[];
}

/** 시리즈별 묶음 (2편 이상인 시리즈만, 최근 글이 올라온 시리즈 순). */
export function seriesGroups(posts: Post[]): SeriesGroup[] {
  const map = new Map<string, Post[]>();
  for (const post of posts) {
    const name = post.data.series?.trim();
    if (!name) continue;
    const list = map.get(name);
    if (list) list.push(post);
    else map.set(name, [post]);
  }

  return [...map.entries()]
    .filter(([, list]) => list.length > 1)
    .map(([name, list]) => ({ name, posts: sortSeries(list) }))
    .sort((a, b) => latest(b.posts) - latest(a.posts) || a.name.localeCompare(b.name, 'ko'));
}

function latest(posts: Post[]): number {
  return Math.max(...posts.map((post) => post.data.date.getTime()));
}

/** 한 글이 속한 시리즈의 다른 글 목록 (현재 글 포함). */
export function seriesOf(post: Post, posts: Post[]): SeriesGroup | null {
  const name = post.data.series?.trim();
  if (!name) return null;
  const list = posts.filter((item) => item.data.series?.trim() === name);
  if (list.length < 2) return null;
  return { name, posts: sortSeries(list) };
}

/* ── 영어판 ─────────────────────────────────────────────── */

let translations: Promise<Map<string, PostEn>> | null = null;

/** slug → 영어판. 빌드 한 번에 한 번만 읽습니다. */
export function getTranslations(): Promise<Map<string, PostEn>> {
  translations ??= getCollection('blogEn').then(
    (list) => new Map(list.map((entry) => [entry.id.split('/').pop() || entry.id, entry]))
  );
  return translations;
}

export async function translationOf(post: Post): Promise<PostEn | undefined> {
  return (await getTranslations()).get(postSlug(post));
}

/** 원문이 번역 이후에 고쳐졌는지 */
export function isStale(post: Post, en: PostEn): boolean {
  const source = post.data.updatedDate ?? post.data.date;
  return source.getTime() > en.data.translatedFrom.getTime();
}

/* ── 태그 ───────────────────────────────────────────────── */

/** 태그 URL 조각. 대소문자를 무시하고, 공백과 `/`(CI/CD 등)는 `-` 로 바꿉니다. */
export function tagSlug(tag: string): string {
  return tag.trim().toLowerCase().replace(/[\s/]+/g, '-');
}

export function tagUrl(tag: string): string {
  return `/tags/${tagSlug(tag)}/`;
}

export interface TagGroup {
  /** 가장 많이 쓰인 표기 (typescript / TypeScript 처럼 갈리면 많은 쪽) */
  name: string;
  slug: string;
  posts: Post[];
}

/** 태그별 글 묶음 (글이 많은 태그 순). posts 의 순서(최신순)를 그대로 유지합니다. */
export function tagGroups(posts: Post[]): TagGroup[] {
  const map = new Map<string, { spellings: Map<string, number>; posts: Post[] }>();
  for (const post of posts) {
    for (const tag of new Set(post.data.tags.map((t) => t.trim()).filter(Boolean))) {
      const slug = tagSlug(tag);
      const entry = map.get(slug) ?? { spellings: new Map(), posts: [] };
      entry.spellings.set(tag, (entry.spellings.get(tag) ?? 0) + 1);
      if (!entry.posts.includes(post)) entry.posts.push(post);
      map.set(slug, entry);
    }
  }

  return [...map.entries()]
    .map(([slug, { spellings, posts: list }]) => ({
      name: [...spellings.entries()].sort((a, b) => b[1] - a[1])[0][0],
      slug,
      posts: list,
    }))
    .sort((a, b) => b.posts.length - a.posts.length || a.name.localeCompare(b.name, 'ko'));
}

/* ── 관련 글 ────────────────────────────────────────────── */

/**
 * 겹치는 태그(개당 2점)와 같은 카테고리(1점)로 점수를 매긴 관련 글.
 * 같은 시리즈 글은 시리즈 상자에 이미 나오므로 뺍니다. 동점이면 최신 글이 먼저입니다.
 */
export function relatedPosts(post: Post, posts: Post[], limit = 3): Post[] {
  const tags = new Set(post.data.tags.map(tagSlug));
  const series = post.data.series?.trim();
  return posts
    .filter((other) => other.id !== post.id && !(series && other.data.series?.trim() === series))
    .map((other) => {
      const shared = [...new Set(other.data.tags.map(tagSlug))].filter((slug) => tags.has(slug)).length;
      const sameCategory = post.data.category && other.data.category === post.data.category ? 1 : 0;
      return { other, score: shared * 2 + sameCategory };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || b.other.data.date.getTime() - a.other.data.date.getTime())
    .slice(0, limit)
    .map(({ other }) => other);
}
