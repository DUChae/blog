---
title: "Starting the blog"
description: "I started a tech blog again. This post covers why I built it, how posts get published, and what the site is built with."
translatedFrom: 2026-11-29
---

My notes kept piling up, but there was nowhere to bring them out. Everything I'd written up lived only inside Obsidian, and in interviews or talks I kept ending up at "I have a write-up on that somewhere." So I built a blog that publishes only the posts that are fine to make public.

## Why a blog again

I've been through Notion, Tistory, and Velog. I could write anywhere, but the reason I couldn't keep going was always the same. **The place I wrote and the place I kept my writing were different.**

- I write notes in Obsidian. Search is fast, and linking notes together is easy.
- A blog is a public space. Once something is up, it's hard to take down.
- If I write the same post twice in two places, one of them eventually gets abandoned.

So I flipped the order. I write in Obsidian and add a single marker only to posts I want to publish. Everything else never leaves the repository.

```yaml
---
title: "Tailscale 완벽 정리"
tags: ["network", "tailscale"]
publish: true   # this one line decides whether it's published
---
```

A note without `publish: true` doesn't go up on the site, no matter how good it is. To keep private folders or personal memos from leaking by mistake, the sync script only looks at files under `개인/Tech/`.

## How this blog is built

I chose Astro as the static site generator. Posts are Markdown, and JavaScript is attached only where it's needed. Diagrams are one of those places.

```mermaid
flowchart TD
  A["Obsidian 개인/Tech"] -->|publish: true| B["GitHub Actions sync"]
  B --> C["Commit to blog repo"]
  C --> D["Astro build"]
  D --> E["Cloudflare Pages deploy"]
  A -.->|other notes| F["Stay private"]
```

Here's the order in which a post goes up.

1. I write a note in Obsidian and put `publish: true` in the frontmatter.
2. I run the sync workflow in GitHub Actions.
3. The script converts Obsidian syntax (`[[링크]]`, `![[이미지]]`) into standard Markdown.
4. Only the converted posts are committed to the blog repository, and Cloudflare Pages rebuilds.

## What this site uses

| Role | Choice | Reason |
| --- | --- | --- |
| Framework | Astro | Markdown posts need almost no JavaScript |
| Styling | Tailwind CSS | Colors and spacing managed in one place |
| Code highlighting | Shiki | Colored at build time, so the browser has nothing to do |
| Diagrams | Mermaid | Editable right inside the post |
| Deployment | Cloudflare Pages | Deploys automatically on commit, generous free tier |

The build output is only static files. With no server, there's little that can slow down and little chance of costs from growing traffic.

## Code looks like this

```ts
type Post = {
  title: string;
  date: string;
  tags: string[];
};

export function isPublished(post: Post): boolean {
  return post.tags.length > 0 && Boolean(post.date);
}
```

## Going forward

If I only publish finished work, nothing gets written. So this blog **also gets things I'm still working through.** I think fixing mistakes later beats leaving nothing behind.

> I think writing things down isn't for later; it's a way to check whether I understand them now.

If something looks off while you're reading, let me know on GitHub. I'll fix it.
