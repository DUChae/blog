---
title: "Binary search to compress to a target file size"
description: "When you compress an image with a quality slider, you only learn the output size after compression finishes. If you have a target size, the only option is to keep changing the quality and compressing again. So I added a mode where you enter a target size and the server finds the quality for you."
translatedFrom: 2026-11-28T11:02:10.182Z
---

When you compress an image with a quality slider, you only learn the output size after compression finishes. If you have a target size in mind, the only option is to keep changing the quality and compressing again. So I added a mode where you enter a target size and the server finds the quality for you.

This post is based on the code after the media optimization service moved to its own server. The code is trimmed for readability; the real file has more input validation and per-format branching.

## Binary search over quality 1–100

If you assume that higher quality means a larger file, the highest quality that stays at or under the target can be found with binary search. The range from 1 to 100 halves on every iteration, so it narrows down in at most 7 steps.

```ts
let low = 1;
let high = 100;
let best = null;     // highest-quality result at or under the target
let smallest = null; // smallest result so far, as a fallback

while (low <= high && (!smallest || Date.now() - startedAt < BUDGET_MS)) {
  const quality = Math.floor((low + high) / 2);
  const buffer = await encode(image.clone(), mime, quality, { fast: true });

  if (!smallest || buffer.length < smallest.buffer.length) {
    smallest = { buffer, quality };
  }
  if (buffer.length <= targetBytes) {
    best = { buffer, quality };
    low = quality + 1;   // it fits, so try a higher quality
  } else {
    high = quality - 1;  // too big, so lower the quality
  }
}
```

`smallest` is the fallback for when the target is too small. If even quality 1 can't meet the target, the server returns the smallest result it got and sends the `X-Target-Met` response header as 0 to say it missed. When it does meet the target, it sends 1, and reports the quality it used in `X-Quality-Used`.

## Separate search encoding from final encoding

The search means encoding many times. sharp's `effort` option trades compression efficiency for speed, so the search runs at low effort, and once the quality is settled the image is encoded one more time at the default effort.

During the search, WebP drops from effort 6 to 1, AVIF from 5 to 0, and PNG and GIF are lowered too. That makes the whole thing at most 7 search encodes plus 1 final encode.

JPEG is the exception. The mozjpeg branch doesn't use this flag, so the search and final encodes do the same amount of work.

```ts
const chosen = best ?? smallest;
const full = await encode(image.clone(), mime, chosen.quality); // default effort

// if the final result is larger than the search result, use the search result as is
return full.length <= chosen.buffer.length ? full : chosen.buffer;
```

The reason for that last comparison is written in a code comment. Higher effort almost always produces a smaller file, but when it doesn't, a result that already fit the target shouldn't get broken. I haven't measured how much smaller it actually gets.

## A 30-second time budget

According to a code comment, encoding a large image to AVIF or WebP can take a long time, and Cloudflare cuts requests off at 100 seconds. So once 30 seconds pass during the search, it stops searching and uses the best result found so far.

This budget is not a promise that "it finishes within 30 seconds." Time is only checked between iterations, so if one search encode runs long, it overshoots by that much.

Because the condition includes `!smallest ||`, the first search step always runs, and the final encode has no limit. There's no record of the 30-second value being validated by measurement, and I haven't timed how long it actually takes.

## What I gained and what I gave up

The gain is a flow where the user gets a result under the target, at high quality, from a single request, without changing the quality over and over. The cost is that one request can encode up to 8 times on the server.

I gave up the promise of "finding the highest quality." Binary search rests on the assumption that file size grows with quality, and I haven't checked that this holds for every format.

For PNG in palette mode, quality under 30 means 16 colors; at or above that it's 256 colors with dithering strength rising with quality; and at 100 it switches to lossless. For GIF, the number of colors changes with quality.

If there are ranges where size doesn't change smoothly, this approach can find a quality that fits the target rather than the highest one.

The too-small-target case is also left as is. It doesn't automatically reduce resolution to hit the target; it returns the smallest result along with a header saying the target was missed.

---

*This post was originally published on Velog on 2026-11-05. Original (Korean): [목표 용량에 맞춰 압축하는 이진 탐색](https://velog.io/@du-log/target-size-binary-search-compression)*
