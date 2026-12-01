---
title: "HTTP 200, but it was an error page: four checks that reject a capture before it is saved"
description: "In a service that makes page thumbnails with headless Chrome, a missing page was saved as a 7KB image of an error screen. This post covers how I added redirect path, on-screen text, and bla…"
translatedFrom: 2026-12-01
source: obsidian
---

I was building a capture service that makes skin preview images automatically. It takes a URL, captures the whole page with headless Chrome, and saves it as WebP. Then a request whose URL was missing one prefix did not fail. It was saved as a 7KB image. When I opened it, it was an error notice page.

> **Summary**
> Problem: On sites that redirect missing pages to an error page and answer HTTP 200 (a soft 404), the error screen was saved as a normal thumbnail.
> Fix: Besides the status code, check the final URL path, error text in the title and visible heading tags, and the pixel deviation of the captured image, before and after capturing.
> Result: In a regression run over 56 skins and 6 general sites, no page was wrongly judged as an error or blank screen (measured locally).

## An error screen that passes a status code check

The first check was simple. If the main document's response code was 400 or higher, the capture failed.

The site in question redirected missing URLs to `/404.html`, and that page answered with HTTP 200. From the browser's point of view, it had opened a normal page, so it went straight through the status code check.

For a thumbnail service, this is a silent failure. The request ends as "done," and the preview slot gets an error screen. Nobody notices until someone looks at it.

## Splitting how to recognize an error screen

Where an error shows up differs from site to site. So instead of one check, I split it into four.

| Check | Where it looks | What it catches |
| --- | --- | --- |
| Status code | Main document response | Sites that honestly answer 4xx or 5xx |
| Final path | `location.href` after redirects | Soft 404s that send you to `/404.html`, `/not-found`, `/error.php` |
| On-screen text | Title, visible h1 and h2, short body | Sites that keep the URL but show "page not found" |
| Blank screen | Pixel deviation of the captured image | Pages that draw nothing without any error |

The path check only looks at the end of the final URL path. Only paths ending in `404`, `not-found`, or `error` match, while paths like `/errors/list` or `/product/404123` pass. I checked with 13 samples that they split as expected.

The on-screen text check was where I worried most about false positives. A normal page body can include a sentence like "If you see a 404 error, refresh the page." So I don't look at the whole body, only the title and the h1 and h2 that are visible on screen. The body is checked only when it is short, under 300 characters, because error pages are usually short.

Below is a simplified version of the actual code.

```typescript
const headings = [...document.querySelectorAll('h1, h2')]
    .filter((e) => e.getClientRects().length > 0) // only what is visible
    .slice(0, 5);
const texts = [document.title, ...headings.map((e) => e.innerText)];
const body = document.body?.innerText.trim() ?? '';
if (body.length < 300) texts.push(body); // body only for short pages
return texts.some((text) => ERROR_TEXT.test(text));
```

There is a reason for using `innerText` instead of `textContent`. `textContent` also picks up text in hidden elements and scripts, so text that never appears on screen could fail the capture.

## Catching blank screens with pixel deviation

The blank screen check decodes the captured image, computes the standard deviation for each of the R, G, and B channels, and averages them. If the value is below 0.002, the screen is treated as a single color.

I set the threshold from actual measurements. A white screen was 0, one line of text on white was about 0.01, and a light gradient was about 0.014. At first I computed over the channels combined, and a dark solid screen came out at 0.056, so it was missed as a blank screen. After switching to per-channel, the same screen came out at 0.00009.

I also measured a size-based approach but dropped it. Dividing WebP bytes by pixel count gave 0.0019 for a blank screen and 0.0028 for one line of text, which is too close.

The calculation runs in a new empty tab, not in the captured page. That way the captured page's scripts can't interfere with it.

## Locking the checks in with tests

I set up a fixed page (fixture) for each check and attached a test.

- A page that sends a 302 to `/404.html`, which returns 200
- An English error screen and a Korean error screen (text in h2)
- An empty page with nothing on it
- A normal page whose body mentions "404 error" (the control, which must be saved)

For the soft 404 test, I first confirmed it failed before the fix. Then I turned off each check one at a time to see whether the matching test failed. Turning off the text check failed the English and Korean tests, and turning off the blank check failed the empty page test.

I also ran it against real sites. When I captured 56 skins and 6 general sites again, no page was wrongly judged as an error or blank screen. The URL with the missing prefix is no longer saved and fails with "page not found."

## What I gained and what I gave up

What I gained is that failures look like failures. Instead of an error screen landing in the preview, the person who made the request gets the failure reason right away.

There are things I gave up too. The path check only looks at path names, so a soft 404 of a different shape has to be added to the list. I wrote that in the code as well. And a 16000px tall page with a single line of text is judged blank. Its deviation comes out at 0.0016, below the threshold. It was the same with the old check, and I haven't changed the threshold yet.

The next post is about the opposite case: two normal pages whose captures didn't finish within 60 seconds.
