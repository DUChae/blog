---
title: "On iPhone, the slider dots climbed over the video as soon as I scrolled"
description: "After I added a video to the main slider, the dots overlapped it on iPhone. WebKit didn't reproduce it, so I fixed the wrong thing and reverted it. The clue that it happened on scroll led m…"
translatedFrom: 2026-12-28
source: obsidian
---

I added a video below the text card on the main slider and deployed it. It was fine when I measured several widths in headless Chrome. But when I opened it in Safari on an iPhone, the slider dots slightly overlapped the video.

> **Problem.** In iPhone Safari, the slider dots overlapped the video right above them. WebKit on desktop didn't reproduce it.
> **Cause.** I concluded that `env(safe-area-inset-bottom)`, which was added to the dots' position, grows after scrolling. Substituting 34px turned the gap from 30px into -4px.
> **Fix.** The dots aren't attached to the bottom of the screen, so I removed that value. The gap stayed at 30px under the same condition. I haven't checked a real iPhone yet.

## An overlap I couldn't reproduce

I first opened an iPhone-sized screen in Playwright's WebKit. I measured between the bottom of the video and the top of the dots, and it was 30px. It stayed at 30px when I changed the width from 320px to 430px, when I opened the production page, and when I went through all the slides once.

At this point I made one fix based on a guess. The height of the video card came from `aspect-ratio`, and I thought the height calculation might differ between iOS versions. So I switched to setting the height with `padding-top: 56.25%`.

After the change, the gap was still exactly 30px. Of course it was. I hadn't reproduced the problem, so this number couldn't tell me whether it was fixed.

## "When I scroll down a little" was the clue

I looked again on the iPhone. The first screen was fine. When I scrolled down a little, that was when the dots moved up.

That one line narrowed the search a lot. If the height calculation were wrong, they should have overlapped from the start. For this to make sense, the dots' position had to include a value that changes on scroll. I opened the CSS for the dots, and there really was one.

```css
.slider-dots {
  position: absolute;
  bottom: calc(24px + env(safe-area-inset-bottom));
}
```

`safe-area-inset-bottom` tells you how much of the bottom of the screen may be covered, for example by the home indicator. The history showed that I had added this line myself in early August, in a cross-browser fix.

When you scroll in Safari, the bottom toolbar collapses. While the toolbar is expanded, it covers the home indicator area, but once it collapses, the page extends to the edge of the screen. If this value grows at that moment, it matches the symptom.

```mermaid
flowchart LR
    A[First screen: toolbar expanded] -->|inset 0px| B[dots bottom 24px]
    B --> C[30px gap from the video]
    A -->|scroll| D[Toolbar collapsed]
    D -->|assume inset 34px| E[dots bottom 58px]
    E --> F[4px overlap with the video]
```

I can also guess why it went unnoticed for more than four months. Until now there was nothing right above the dots. Even if they moved up a little, they were over a background photo. Once the video took that spot, it showed up as an overlap.

## I created the symptom by substituting the value

WebKit on desktop has no home indicator, so this value is always 0. That's why I couldn't reproduce it. So I intercepted the CSS response and put 34px in place of `env()`. It's the number commonly cited for iPhones with a home indicator in portrait.

```js
await page.route('**/responsive.css*', async (route) => {
  const res = await route.fetch();
  const css = (await res.text())
    .replace(/env\(safe-area-inset-bottom\)/g, '34px');
  await route.fulfill({ response: res, body: css });
});
```

This time I measured before fixing, and for the first time the overlap showed up as a number. I measured with Playwright WebKit. In the 34px row, the values were the same at widths of 320px, 390px and 768px.

| Condition | Gap before the fix | Gap after the fix |
| --- | --- | --- |
| inset 0px (first screen) | 30px (widths 320px to 430px) | Not measured again, since it works out to the same 24px |
| inset 34px (imitating a collapsed toolbar) | -4px | 30px |

The fix is one line. I reverted the earlier `padding-top` change because it had no evidence behind it.

```diff
 .slider-dots {
   position: absolute;
-  bottom: calc(24px + env(safe-area-inset-bottom));
+  bottom: 24px;
 }
```

Safe area values are needed for buttons attached to the bottom of the screen with `position: fixed`. These dots are attached to the bottom of the slider box, so they had no reason to meet the home indicator. The back-to-top button on the same site is fixed to the screen, so I left it as it was.

## What I checked and what I still don't know

The fix is deployed to production. But I haven't yet checked the fixed screen on a real iPhone.

One more thing bothers me. Safe area values from `env()` are generally described as going together with `viewport-fit=cover`, and this page doesn't have that setting. My only basis for saying the value changes anyway is that the symptom and the arithmetic match. I haven't printed the value on a device.

Next time I meet a problem that only happens on a device, I'll look at "when does it happen" before the code. "It overlaps" led me to fix the wrong place, and "it happens when I scroll" led me to one line.
