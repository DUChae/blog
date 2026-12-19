---
title: "I put a security policy on the admin screen, and the preview slider stopped"
description: "I built the editor with its shell outside any iframe and only the canvas inside one. When a CSP was put on the admin screen, the preview drawn with srcdoc inherited the parent's policy and…"
translatedFrom: 2026-12-19
source: obsidian
---

While preparing to put the editor into the existing admin screen, I set a recommended security policy (CSP). It allows scripts only from same-origin files. With that policy on, I opened the preview, and the slider's "next slide" button never appeared.

> **Summary**
> Problem: With `script-src 'self'` on the admin screen, the menu toggle and slider scripts inside the preview were blocked.
> Cause: The preview was drawn as a `srcdoc` iframe, so its document inherited the admin screen's CSP.
> Fix: The preview now opens a short-lived URL on the site domain (a different origin). In a test with the same policy, the scripts ran and there were 0 CSP errors.

## The shell outside, only the canvas in an iframe

First, how the screen is split. The editor shell, meaning the parts list on the left, the property panel on the right and the toolbar on top, is not in an iframe. It attaches with React directly to one `div` the admin screen provides. The code is simplified from the real code.

```ts
export function mount(element: Element, options: MountOptions) {
  const root = createRoot(element);
  root.render(<Editor {...options} />);
  return { update, unmount };
}
```

Only the canvas in the middle, where the customer's page is drawn, is an iframe. Puck draws the canvas inside an iframe (`#preview-frame`) by default, and you can turn it off with `iframe: { enabled: false }`. According to the Puck docs, turning the iframe off also turns off switching between PC and mobile widths.

| Part | iframe | Reason |
| --- | --- | --- |
| Editor shell | Not used | Attaches directly, in the same document, to the spot the admin screen provides |
| Canvas | Used (same origin, `about:blank`) | Page CSS and editor CSS don't mix, and the width can be switched |
| Full preview | First `srcdoc`, now a site URL | The subject of this post |

Other tools split things in a similar way. GrapesJS's official docs keep the canvas in an iframe and provide functions to get its window and document. Shopify's theme editor docs say the editor sends events inside "the theme page (the preview of the theme)". Both separate the editing tool and the real page into different documents.

## With iframes, tests must pick the right iframe

Using several iframes confuses browser tests. Early on, when the public HTML preview went on the same screen, tests were finding the canvas with `frameLocator("iframe")`, so the preview was drawn only when expanded.

Later the section picker got thumbnail previews, and those were iframes too. In a full run, the 375px pixel comparison test failed once and passed on rerun. The shared helper searched for `"iframe"`, so it could also catch the thumbnail iframes. I narrowed it to the canvas id.

```diff
- const frame = page.frameLocator("iframe");
+ // 섹션 고르기 창의 미리보기 그림도 iframe이라 캔버스만 고른다.
+ // (The section picker's thumbnails are iframes too, so pick only the canvas.)
+ const frame = page.frameLocator("#preview-frame");
```

## The srcdoc preview inherited the parent's policy

The full preview built the public HTML and put it into an iframe with `srcdoc`. It was convenient because it could show the page right away without a server.

The problem was that a `srcdoc` document inherits the parent document's CSP. With `script-src 'self'` on the admin screen, the inline scripts in the public HTML (menu toggle, slider, code block scripts) were blocked inside the preview too. Running the same test on the code before the fix failed, because the slider buttons never appeared.

There were two options.

| Option | Cost |
| --- | --- |
| Allow `'unsafe-inline'` for scripts | One preview weakens the policy for the whole admin screen |
| Open the preview at a URL on the site domain | The server needs one more preview request |

I decided to open it at a URL on the site domain.

## The preview moved to another origin

The editor sends the current, unsaved document to the server, and the server returns HTML drawn the same way as the public page at a short-lived URL. The URL looks like `https://site.example.com/__preview/<token>` (a made-up address). Only that domain is added to the admin screen's policy.

```diff
- frame-src 'self'
+ frame-src 'self' https://site.example.com
```

Now that the preview is a different origin, the editor can't look inside it. A small script in the preview HTML keeps links from navigating away, and the editor only receives the notices that script sends. The real server doesn't exist yet, so I tested with a fake server that uses another port as another origin.

| Check | Result |
| --- | --- |
| Preview with the recommended CSP on | Slider "next slide" and menu toggle run |
| CSP errors | 0 |
| Links inside the preview | Don't navigate, only show a notice |
| Test app without a server | Falls back to `srcdoc` when there is no preview URL |

## What is not decided yet

I heard that the operations side may change things so that screens are no longer wrapped in iframes. If that policy also stops the site domain from being placed inside another screen, the iframe preview won't open. In that case the same URL can be opened in a new tab instead.

I don't know which way it will go yet, so I left it as a question for the server person. Even if it moves to a new tab, the request where the server returns the preview URL can stay the same.

An iframe is a boundary that separates policies and documents. On the canvas, that boundary kept the CSS from mixing. In the preview, `srcdoc` did not form that boundary and took the parent's policy as it was. Even with the same iframe, what it separated was different in each place.
