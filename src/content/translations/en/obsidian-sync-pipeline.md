---
title: "Rules for moving Obsidian notes to the blog"
description: "I wrote down the sync rules that pick only the posts to publish out of a private vault. It covers the publish marker, syntax conversion, and the safeguards, in that order."
translatedFrom: 2026-11-29
---

What I spent the longest on while building the blog was the problem of the place I write and the place I keep my writing drifting apart. This post records the rules I set to solve it.

## One line decides publishing

The script looks only at notes under `개인/Tech/`, not the whole vault. Of those, only notes with `publish: true` in the frontmatter go out.

```yaml
---
title: "Tailwind v4 도입 메모"
created: 2026-11-20
tags: [css, tailwind]
category: "프론트엔드"
publish: true
---
```

A note without the marker doesn't go up on the site, however well it's organized. To unpublish, I remove `publish: true` and run the sync again. That also takes down the post that was previously published.

| Case | Result |
| --- | --- |
| `publish: true` | Published |
| `publish: false` or no marker | Not published |
| `publish: true` + `draft: true` | Not published |
| Notes outside `개인/Tech/` | Not even read |

## How Obsidian syntax gets converted

As the writer, there's no reason to change the syntax. I write the way I always do, and it's converted on the way out.

- `![[스크린샷.png|400]]` → an image tag. The file is copied too.
- `[[노트 이름]]` → a link if the note is published, otherwise just the text. This is a choice to avoid creating broken links.
- `> [!tip] 제목` → a blockquote with a bold title.
- `==강조==` → highlight, `%%주석%%` → removed.
- Syntax inside code blocks is left alone.

```python
# [[wiki links]] inside code blocks are left as is
def convert(text):
    return text.replace("[[", "[").replace("]]", "]")
```

## Where the safeguards are

What's scary about automation is something leaking by mistake. So I put up three layers.

1. **Read scope**: the script doesn't open files outside `개인/Tech/`.
2. **Write scope**: if output would land outside `src/content/blog/` and `public/images/vault/`, it stops immediately.
3. **Commit scope**: the workflow checks the list of changed files, and if anything outside that changed, it fails without committing.

I added one more on top. The build runs before the commit. A post that breaks the build doesn't go up on the site.

## What's left

Images are collected in the vault's `image/` folder, and many notes have files with similar names. So that files with the same name don't overwrite each other, I appended a short hash to each file name. It looks a bit messy to a human, but an image that's already published never turns into a different one.
