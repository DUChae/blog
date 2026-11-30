---
title: "Detail pages had the list URL as their canonical, so I gave each post its own and dropped hreflang"
description: "Notice, research, and archive detail pages all pointed their canonical at the list page, because the SEO partial couldn't handle query strings. I made the partial accept a query so each post gets its own canonical, and removed hreflang from detail pages where the loader can't tell whether a translation exists."
translatedFrom: 2026-11-27T21:12:51.720Z
---

On October 16, while checking search visibility, I found that every notice, research, and archive detail page pointed its canonical at the list page. No matter how many detail pages there were, there was only one canonical: the list URL.

The code left the reason in a comment. `seo-meta.php` didn't support query string canonicals, so it grouped them under the list path.

> Problem. Detail pages had the list URL as their canonical, so no post had a unique URL.
> Fix. I made `seo-meta.php` accept `query` so the `post.php?id=` URL is used as the canonical, and removed `hreflang` from detail pages where it's unknown whether a translation exists.
> Result. Rendering one notice detail with the before and after files, the canonical changes from `/notice/?lang=ko` to `/notice/post.php?id=12&lang=ko`, and `hreflang` links go from 3 to 0 (placeholder post id, domain omitted).

## I rendered before and after with the same input

`seo-meta.php` is a partial that takes a `$seo` array and outputs meta tags. I pulled the old file and the current one, rendered each with the values the notice detail page used to pass, and read the canonical and `hreflang` links.

| Call | canonical | `hreflang` links | `og:locale:alternate` |
| --- | --- | --- | --- |
| Before, notice detail | `/notice/?lang=ko` | 3 | 1 |
| After, post 12 | `/notice/post.php?id=12&lang=ko` | 0 | 0 |
| After, post 13 | `/notice/post.php?id=13&lang=ko` | 0 | 0 |

The post titles and ids are placeholders, and I measured by `include`-ing the file with `php -r` on local PHP 8.5.4. I only compared the rendered meta tags; I didn't measure how search results changed.

That commit touched 59 files, so it also includes unifying the site name, structured data for events, and sitemap improvements. This post covers only canonical and `hreflang`. Here's what changed on the calling side. This is an excerpt.

```diff
-        'path' => '/notice/',
+        'path' => '/notice/post.php',
+        'query' => $post ? ['id' => (string) $post['id']] : [],
+        'robots' => $post ? '' : 'noindex,follow',
+        // Some posts are published in only one language, so don't output unverified translation URLs.
+        'alternates' => false,
```

## If I don't know a translation exists, I don't write hreflang

The old partial added three `hreflang`s to every page: Korean, English, and `x-default`. That's correct for regular pages, since both languages exist.

Detail pages are different. Some posts are published in only one language, and at the time the loader didn't say whether a post in the other language existed. I couldn't find such a value in the current `data_loader.php` either.

Declaring a nonexistent English URL as `hreflang` would point to a page that doesn't exist.

So passing `false` for `$seo['alternates']` now drops both `hreflang` and `og:locale:alternate`. Regular pages and event pages default to `true`, so they stay bidirectional. Detail posts that do have a translation currently have no `hreflang` either.

## I kept this check as code

In the same commit, I wrote a new 128-line `validate_seo.py` (129 lines now).

It renders with PHP and parses with the Python standard library, with no external packages.

It checks Korean and English titles, 20 cases covering 10 URLs in both languages, HTML and JSON-LD escaping, and 30 sitemap URLs, and also confirms that Korean-only posts have no `hreflang`.

Running it today gave `PASS: KO/EN titles, 20 URL cases, escaping, JSON-LD and 30 sitemap URLs.`. The repository has no CI, though, so it doesn't run automatically on merge; it has to be run by hand.

I got the verification wrong twice. The first time it failed because the PHP DOM extension wasn't installed locally, so I switched to the standard `HTMLParser`.

A temporary check that verified 46 responses against a local server failed because it also counted the `<a hreflang>` on language switch links, so I fixed it to look only at `<link>` in `<head>`. I didn't keep this 46-response check in the repository.

## Posts with translations have no hreflang either

Every post now has a unique canonical, and empty detail pages become `noindex`. The cost is that even posts with a translation can't provide the information linking the two languages.

If the loader is changed to return whether a post in the other language exists, these posts can get `hreflang` too. This commit didn't touch the loader.

---

*This post was originally published on Velog on 2026-11-09. Original (Korean): [상세 글의 canonical이 목록 주소였어요, 그래서 글마다 바꾸고 hreflang은 뺐어요](https://velog.io/@du-log/상세-글의-canonical이-목록-주소였어요-그래서-글마다-바꾸고-hreflang은-뺐어요)*
