---
title: "Two pages that never finished within 60 seconds, for different reasons"
description: "Two sites hit the 60-second capture limit every time. One never fired load because of an external resource that never answered, and the other stalled while capturing a very long document as…"
translatedFrom: 2026-12-01
source: obsidian
---

Every time I ran a regression check that recaptures 56 skins, one of them failed. Three attempts, and all three went over the 60-second limit. When I widened the test to general sites, the Korean Wikipedia article on South Korea ("대한민국") failed the same way.

> **Summary**
> Problem: One skin page and a very long wiki article went over the 60-second capture limit every time.
> Cause: The skin never fired the load event because of external resources that never answered, and the wiki article stalled at the step that captures the whole page as one image.
> Result: Waiting at most 15 seconds for load and 3 seconds for web fonts, and clipping documents longer than the maximum height, changed the result from 55 of 56 saved to all 56 saved (measured locally, sequentially).

## Not treating two failures as one

Both ended as "over 60 seconds," but they stopped at different steps. So the first thing was to separate whether it was our code or the site or the browser.

The first thing I did was open the same URL in plain headless Chrome without our code. No block rules, no scrolling, no popup handling.

## The skin page: load never came

Even in plain headless Chrome, that skin did not fire the load event within 70 seconds. DOMContentLoaded, when the document is ready, came in 3 to 7 seconds. It was a problem on the site's side, not in our code.

Looking at the requests still unfinished after 25 seconds, there were two. A background texture image and a video on an external server. Connections to that server simply timed out. The page was fully drawn, but these two requests kept load from finishing.

The fix was to stop waiting for load forever. Once the document is ready, load is awaited for at most a quarter of the time limit (15 seconds), and then we move on.

But with only the load cap, the test still failed. The next step waited on `document.fonts.ready`, which doesn't resolve before load. So I put a 3-second cap on the web font wait as well. Below is a simplified version of the actual code.

```diff
- await page.goto(url, { waitUntil: 'load' });
- await page.evaluate(() => document.fonts.ready);
+ await page.goto(url, { waitUntil: 'domcontentloaded' });
+ // wait at most 15 seconds for load and ignore the timeout
+ await race(waitForLoad(page), Math.min(remaining(), timeoutMs / 4)).catch(ignoreTimeout);
+ // fonts.ready doesn't resolve before load, so wait at most 3 seconds
+ await page.evaluate(() => Promise.race([document.fonts.ready, sleep(3000)]));
```

I tested this with a fixed page. It has an image below the body that doesn't answer for 30 seconds, captured with a 12-second limit. Before the fix it failed on the time limit, with only the load cap it still failed, and with both it passed.

## The wiki article: it stalled at the moment of capture

The wiki article was a different story. Load took 3 seconds, and scrolling to the end took 9 seconds. It stopped at the final capture step, the one with the `captureBeyondViewport` option that captures past the viewport in one image.

The document was 39,302px tall. Our service already requests a clip of at most 16,384px, and it still stalled. Changing the image format, the scale, or the clip size made no difference, and turning the option off finished within 0.5 seconds.

I built several reproduction pages. A simple 260,000px page and a 20,000px layered page didn't stall. A copy of the wiki article cut in half, at 19,000px, still stalled. I never found the exact cause inside Chrome. What's left is a hypothesis that the option tries to draw the whole document rather than the clipped area.

I did find a way that reliably works. Before capturing, fixing the height of `html` and `body` to the maximum height and hiding the overflow made the capture finish in 1 to 3 seconds. It was the same at 16,384px, 16,500px, and 18,000px.

```typescript
if (height >= MAX_HEIGHT) {
    await page.addStyleTag({
        content: `html, body { height: ${MAX_HEIGHT}px !important;
                   max-height: ${MAX_HEIGHT}px !important; overflow: hidden !important }`,
    });
}
```

I couldn't reproduce this part with a fixed page, so there's no test for it. I only confirmed it with the real wiki article.

## Result

Both fixes went in while the service was written in PHP, and carried over the same way when I rewrote it in Node.js. The table below was measured sequentially in the same local environment for both.

| Page | Before the fix | After the fix (PHP) | After the Node rewrite |
| --- | --- | --- | --- |
| Skin with a resource that never answers | Over 60 seconds, failed 3 times | Saved in 24 to 34 seconds | Saved in 19.7 seconds |
| Wiki "대한민국" article | Over 60 seconds | Saved in 20.6 seconds | Saved in 13.2 seconds |
| 56-skin regression | 55 saved | 56 saved | 56 saved |

In the skin thumbnail, only the external background texture and video that never answered are missing. Comparing by eye, the rest was normal.

## What I gained and what I gave up

What I gained is that one problematic resource on a site no longer blocks the whole capture. If one resource is late, only that part is missing and the rest gets captured.

What I gave up is completeness. Images that don't finish within 15 seconds are not in the thumbnail. Pages longer than 16,384px are cut off at the bottom. If long pages turn out to be common, that threshold needs to be set again.

Not finding the root cause also remains. I worked around the wiki article stall without knowing why it happens. It's something to check again when the Chrome version changes.

The next post is about deciding to rewrite this service from PHP in Node.js.
