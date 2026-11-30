import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

/**
 * 블로그 글 컬렉션.
 * - 직접 쓴 글과 Obsidian 에서 동기화한 글 모두 이 스키마를 따릅니다.
 * - `scripts/sync-from-obsidian.mjs` 가 만들어 내는 frontmatter 도 여기에 맞춰집니다.
 */
const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string().max(160),
    description: z.string().max(400).default(''),
    date: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
    /** obsidian = 볼트에서 자동 동기화된 글 */
    source: z.enum(['obsidian', 'manual']).default('manual'),
    /** 동기화된 글의 원본 노트 이름 (표시용) */
    note: z.string().optional(),
    /** 주제 분류. 목록에서 필터 칩으로 걸러 봅니다. */
    category: z.string().optional(),
    /** 같은 시리즈 글을 묶어 보여 줍니다. */
    series: z.string().optional(),
    /** 시리즈 안에서의 순서 (작을수록 먼저) */
    seriesOrder: z.number().optional(),
    /**
     * 글 본문의 언어. 지금은 한국어 원문만 있어서 기본값이 'ko' 입니다.
     * EN 모드에서 'ko' 글을 열면 본문 위에 번역이 없다는 안내를 보여 줍니다.
     */
    lang: z.enum(['ko', 'en']).default('ko'),
  }),
});

/**
 * 글의 영어판. 파일 이름은 한국어 원문 파일 이름과 같게 둡니다(같은 slug).
 * Obsidian 동기화가 건드리지 않도록 src/content/blog 밖에 둡니다.
 */
const blogEn = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/translations/en' }),
  schema: z.object({
    title: z.string().max(200),
    description: z.string().max(500).default(''),
    /** 번역할 때 기준으로 삼은 원문의 날짜 (updatedDate, 없으면 date). 원문이 이보다 새로우면 안내를 띄웁니다. */
    translatedFrom: z.coerce.date(),
  }),
});

export const collections = { blog, blogEn };
