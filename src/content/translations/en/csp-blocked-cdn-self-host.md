---
title: "Icons disappeared in production, and the cause was a CSP header that wasn't in our repository"
description: "I opened a production page after a while and the icons were gone and the font had changed. A CSP header that wasn't in our repository was attached to production responses and blocked our CD…"
translatedFrom: 2026-12-28
source: obsidian
---

I opened a production page for the first time in a while, and the icons on every card were gone. The lettering looked different too. I couldn't tell what had changed just by looking at the screen.

> **Problem.** On the production page, the icons disappeared and the font fell back to a default one.
> **Cause.** Production responses carried a CSP header that wasn't in our repository, and its allowlist didn't include the two CDNs we used.
> **Fix.** I moved four libraries onto our server. I opened 16 screens in headless Chromium with the production policy applied to local responses, and there were 0 CDN blocks.

## Block messages piled up in the console

When I opened the browser console, red lines had piled up. Shortened, they looked like this.

```text
Loading the stylesheet 'https://cdn.jsdelivr.net/.../bootstrap-icons.min.css'
violates the following Content Security Policy directive: "style-src ..."
The action has been blocked.
```

CSP (Content Security Policy) is a response header in which the server tells the browser, "this page may only load resources from these addresses." The browser blocks styles and fonts from any address not on the list before requesting them.

I also noticed that the same message appeared twice. One said `report-only`, and the other said `The action has been blocked`. A policy that only records and a policy that actually blocks were both in place.

## A setting that was nowhere in the repository

I first searched the repository for a CSP setting and found not a single line. So I read the headers of the production response directly, and the policy was there. I assume the web server or a proxy in front of it adds the header. I couldn't confirm when it was added.

Matching what was blocked against what changed on screen explained the symptoms.

| Resource | Loaded from | What happened in production |
| --- | --- | --- |
| Bootstrap Icons | jsDelivr | Icons disappeared |
| Pretendard font | jsDelivr | Shown in a default font |
| AOS, Swiper | unpkg, jsDelivr | Scroll effect and slider files violated the policy |

I could never have met this problem while developing locally. PHP's built-in server doesn't add this header.

## Ask for an exception, or bring the files in

There were two options.

| Option | Upside | Concern |
| --- | --- | --- |
| Ask the server admin to allow the CDNs | No code changes | The screen stays broken until it's applied, and it can break again if the policy changes |
| Keep the files on our server | We can fix it right away, and it falls under `'self'` in the policy | We have to update versions ourselves, and the repository grows |

I chose to bring the files in. I pinned the versions we were already using and put them in the folder names. Swiper had only a major version, `@11`, so I pinned it to 11.2.10. The code below is simplified.

```diff
-<link rel="stylesheet"
-  href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css">
-<link rel="stylesheet" href="https://unpkg.com/aos@2.3.4/dist/aos.css">
+<link rel="stylesheet"
+  href="<?= assetUrl('/inc/vendor/bootstrap-icons-1.11.3/bootstrap-icons.min.css') ?>">
+<link rel="stylesheet" href="<?= assetUrl('/inc/vendor/aos-2.3.4/aos.css') ?>">
```

Changing the stylesheet links wasn't the whole job. For the font, CDN addresses were in both the `@font-face` rules of the shared CSS and the `preload` tags in `<head>`. The pages that use the slider each had their own addresses as well. I left Google Fonts alone because the policy allows it.

## I checked by applying the production policy locally

Since the policy exists only in production, a good-looking local screen proves nothing. So I read the production header, attached it to the local document response, and opened the page in headless Chromium. In Playwright it looks like this (simplified).

```js
await page.route(localUrl, async (route) => {
  const res = await route.fetch();
  await route.fulfill({
    response: res,
    headers: { ...res.headers(), 'content-security-policy': productionCsp },
  });
});
page.on('console', (m) => {
  if (m.text().includes('Content Security')) console.log(m.text());
});
```

The thing to see in the diagram is that only the policy comes from production, while the code is local.

```mermaid
flowchart LR
    A[Production response] -->|read only the CSP header| C[Test script]
    B[Fixed code on the local server] --> C
    C --> D[Headless Chromium]
    D --> E[Check for block messages]
```

I opened 16 public screens this way, and there were 0 CDN blocks. After deployment, I confirmed that the HTML of the production page where I first saw the problem had no CDN addresses left, and that the moved files all responded with 200.

This method had a bonus. It showed me that the same policy also blocks the map iframe on the venue section. For YouTube thumbnails, I judged from the policy text that they are blocked. Neither is a resource we can replace with our own files, so I wrote them up as an allowlist request for the server admin, and that is still open.

I also took on some costs. The font alone added 6.7MB to the repository, and we now have to keep up with library security updates ourselves. I also wrote one rule in the work log: don't add new external resources through a CDN. They work locally and break only in production.
