---
title: "Why I got the original back after asking for a resize"
description: "I asked the server to shrink an image to 90%, and sometimes it returned the original, unresized. Honoring the request instead could make the result larger than the original. This post records solving those two problems in turn."
translatedFrom: 2026-11-27T18:04:22.066Z
---

I asked for an image to be shrunk to 90%, and sometimes the server returned the original, unresized. Honoring the request, on the other hand, could make the result larger than the original. This post records how I worked through those two problems in turn.

> **Problem.** Even with resizing on, an already compressed file kept its resolution, because the rule "if the result is at least as large as the original, return the original" was applied first.
> **Fix.** When a request actually shrinks the image, returning the original is blocked so the resolution is honored, and when the result grows, the server recommends measured settings instead.
> **Result.** Before the fix, 6 of 8 cases returned the original; after the fix, every tested setting came out at the requested resolution (based on a 200x100 synthetic JPEG and local handler calls).

## Shrunk to 90%, got the original back

The compression route has the safeguard covered in part 2: if the re-encoded result is at least as large as the original, it discards the result and returns the original bytes. I added it to prevent compression from making files bigger.

But when the resize option meets this rule, there's a problem. Shrinking an already compressed JPEG to 90% and re-encoding it can produce a file larger than the original even though the resolution went down. In that case the rule kicked in and the unresized original went out.

The symptom was "the resize value is sometimes ignored." Testing eight settings with a 200x100 JPEG, 6 returned the original before the fix. The settings mixed scales from 65% to 100%, custom widths of 180 and 250, and a target size combined with 90%.

The same thing can happen with larger files. Below are measurements from a synthetic file made to show this. I took a 1200x800 noise JPEG (quality 50) as the original and re-encoded it at different widths and qualities.

| Request | Output resolution | Output bytes | vs. original (56,406) |
| --- | --- | --- | --- |
| Width 1200, quality 80 | 1200x800 | 69,515 | Larger |
| Width 1080, quality 80 | 1080x720 | 92,305 | Larger |
| Width 1080, quality 60 | 1080x720 | 47,053 | Smaller |
| Width 600, quality 60 | 600x400 | 10,718 | Smaller |

The environment was Node v24.20.0 and sharp 0.34.5, with a synthetic image I made myself. This doesn't mean real photos come out at the same sizes. The table only shows that shrinking can make a file larger.

## The cause: two kinds of requests used the same check

I narrowed down the cause by reading the code. The condition for returning the original only looked at the result's bytes and format, not at whether the user had asked to reduce the resolution.

```ts
// before the fix (simplified)
const returnOriginal =
  outputMime === mimeType && outputBuffer.length >= originalSize;
```

By file size alone, that's the right call. But for a request to reduce the resolution, I decided the requested resolution comes first even if the file ends up larger than the original. Returning the original would mean not honoring the request.

## Block returning the original only when the image actually shrinks

The fix is to compute "does it actually shrink" separately and include it in the return-original condition. The simplified diff looks like this.

```diff
+ let requiresResize = false;
  if (maxWidth !== undefined || maxHeight !== undefined) {
+   requiresResize =
+     (maxWidth !== undefined && maxWidth < displayWidth) ||
+     (maxHeight !== undefined && maxHeight < displayHeight);
    sharpInstance = sharpInstance.resize(maxWidth, maxHeight, {
      fit: "inside", withoutEnlargement: true,
    });
  }
- const returnOriginal = outputMime === mimeType && outputBuffer.length >= originalSize;
+ const returnOriginal =
+   !requiresResize && outputMime === mimeType && outputBuffer.length >= originalSize;
```

There's a reason the condition is "it actually shrinks" rather than "a resize was requested." The server never enlarges, so a request with a width larger than the original, or with 100% selected, keeps the same output resolution. In that case returning the original doesn't break the request, so the existing behavior stays.

Display size is calculated with EXIF rotation applied. When the orientation value is 5 or higher, width and height swap, so in the same code `displayWidth` and `displayHeight` are set based on the rotated image.

There was an alternative I dropped: keeping the behavior of ignoring the resize request when the file would grow. The code would stay the same, but the output of a shrink request would actually be the original, so I chose to honor the requested size.

### So what about results that got larger?

Honoring the requested resolution meant the result could now be larger than the original. So I added a feature where, only when that happens, the server tries alternatives and reports them.

It tries at most twice. First it encodes at about 75% of the current quality, and if that result is smaller than the original, it recommends that quality. If it doesn't get smaller, it halves the output width and tries once more at the same quality.

Each trial encode has a 3-second time limit. If a trial fails or times out, the current result is still returned as is. Trial encodes aren't counted in job stats, so a single request leaves only one start-and-success pair.

The recommendation isn't applied automatically. The screen shows a notice saying "The file is larger than the original," along with the recommended quality, a width if needed, and the output size verified with that setting. When no recommendation is found, it says "No smaller result was found within the tested range."

## Checking the recommendations by calling the handler directly

I verified it with a script that sends synthetic JPEGs to the real compression handler. Two originals (quality 30 and 85, 200x100) were requested at quality 100 with a 90% shrink. Then I checked whether re-requesting with the recommended settings matched the reported bytes.

| Original | Requested result (quality 100, 90%) | Recommendation | After applying it |
| --- | --- | --- | --- |
| 5,165 bytes | 21,189 | Quality 75, width 90 | 814 |
| 13,488 bytes | 22,229 | Quality 75 | 6,359 |

Re-requesting with the recommendation applied as is gave the same bytes the server had reported. A request with recommendation trials turned off matched the main result of one with them on, and one request's stats were a single start-and-success pair. Analytics events were collected in memory instead of a real DB for this check.

There are things I haven't verified yet. I didn't test how the notice looks in the browser or how it behaves when deployed to the production server. Nothing was compared against real user files or production logs, and all the files above are synthetic images.

There are also cases where no recommendation is found. Since it only tries twice, it can miss a smaller setting even when one exists, and in that case it tells the user to compare the current result with the original and choose.

---

*This post was originally published on Velog on 2026-11-23. Original (Korean): [줄여 달라고 했는데 원본이 돌아온 이유](https://velog.io/@du-log/resize-request-returns-original)*
