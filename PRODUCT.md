# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences in roughly equal weight (confirmed by the owner).

- People evaluating DU as a Product Engineer (hiring managers, leads) who browse posts and the About page as evidence of how DU works.
- Developers arriving from search for one specific problem, who read one post and may move on to related posts.

## Product Purpose

DU's personal technical blog. Its first job is to be DU's own archive of work records: what was built, decided, broken and fixed, written down so it accumulates. Success means the archive keeps growing and stays easy to browse, not traffic or conversion (confirmed by the owner).

## Positioning

Posts are first-hand build logs from real projects (multi-tenant service, AI code-generation tool, AI document generator, public-sector sites, media optimization), often written as long series that follow one project over months, including what went wrong.

## Operating Context

- Posts are written in a private Obsidian vault and synced into `src/content/blog/` by `scripts/sync-from-obsidian.mjs`; older posts were imported from velog.
- 143 posts across 5 categories (AI·도구, CS·알고리즘, 백엔드, 트러블슈팅·회고, 프론트엔드) and 14 series (largest: JavaScript 26, AI 코드 생성 도구 19, Next.js 16, 멀티 테넌트 구축기 15).
- Post bodies are Korean; titles are often long, full sentences.
- Deployed as a static site on Cloudflare Pages (https://blog-bvb.pages.dev).

## Capabilities and Constraints

- Astro 5 SSG, Tailwind CSS 4, Shiki dual-theme code highlighting, GFM tables, Mermaid diagrams rendered client-side, RSS, sitemap, SEO metadata.
- Must keep (confirmed): KO/EN UI toggle (both languages rendered at build, CSS shows one), light/dark theme with system default and no flash, the home hero animation (HeroVisual.astro), browsing by series.
- Category filter is not a confirmed must-keep.
- Post bodies are not translated; EN mode shows a notice on Korean posts.

## Brand Commitments

- Name: DU. Role: Product Engineer. Site title "DU · Dev Blog", short title "DU.dev".
- Tagline (KO/EN) lives in `src/consts.ts`.
- Contact is GitHub only; no public email yet.

## Evidence on Hand

- Real posts, series and categories in `src/content/blog/`.
- Velog thumbnails under `public/images/velog/`.
- No testimonials, metrics, or employer claims exist; do not invent them.

## Product Principles

1. The archive comes first: every design choice should make the body of work easier to accumulate and browse.
2. Series are the spine: long-running project logs should read as connected stories, not scattered posts.
3. Reading a single post must stay comfortable for a searcher who never sees the home page.
4. Show the work, don't describe it: credibility comes from the posts themselves.
