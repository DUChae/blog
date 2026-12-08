---
title: "Feedback said YouTube embeds didn't work, so I stored only the URL instead of allowing iframes"
description: "I got feedback that YouTube videos couldn't be added in the admin editor. The editor had no plugin for it, and the sanitizer removed iframes. Instead of opening iframes in the sanitizer, I…"
translatedFrom: 2026-12-08
source: obsidian
---

An agency staff member who uses the board sent feedback: "I can't add YouTube videos." But the site already had a YouTube feature I had added two months earlier. If a paragraph held only a YouTube URL, the public page turned it into a video card. Inside the editor, though, it looked like a plain blue link.

> **Problem.** There was no way to add a video in the editor, and the existing feature worked only on the public page, so the people writing posts couldn't see it.
> **Decision.** I didn't allow iframes in the sanitizer. The editor now saves only the video URL, and the card is built at render time.
> **Result.** In headless Chrome I checked inserting, saving, the card on the public page, and editing again. I haven't yet confirmed actual playback in a real browser.

## Two layers of reasons videos didn't go in

When I opened the code, there were two layers.

First, the editor (CKEditor 5) had no media embed plugin. The custom build included it, but it was missing from the plugin list and the toolbar in the init config.

Second, HTML Purifier cleans the body right before saving, and `iframe` wasn't on its allow list. So even if an iframe got in some other way, it disappeared on save. A query on the production DB showed 0 posts with an iframe left in the body (queried 2026-12-08).

On the other hand, 132 of 209 posts already had a YouTube URL in the body. Staff were already pasting URLs. They just didn't know those became cards on the public page.

## What form to store the video in

Adding a media embed button to the editor was settled. The open question was what the saved HTML should contain. The sanitizer is the only security boundary on this site, so what it allows was the core of the decision.

| Option | What gets saved | What the sanitizer has to open |
| --- | --- | --- |
| A. Save the iframe as is | `<iframe src="...">` | The iframe tag and an allowed-domain regex |
| B. Save only the URL | `<figure class="media"><oembed url="..."></oembed></figure>` | One element with a single `url` attribute |

CKEditor's media embed has a setting called `previewsInData`. With `true` it saves the iframe preview too. With `false` it keeps only the URL in an `oembed` element, as in option B above.

## Store only the URL, build the card at render time

I chose B. On the editor side, I removed every provider except YouTube and turned off saving previews. In the sanitizer, I registered `oembed` as a new element and typed its `url` attribute as a URI, so the sanitizer filters out URLs like `javascript:`. The code below is simplified.

```diff
 // Editor init config
+mediaEmbed: {
+    previewsInData: false,
+    removeProviders: ['dailymotion', 'spotify', 'vimeo', /* ... */],
+},

 // Sanitizer config
-'figure[class],figcaption,img[src|alt|class|style],' .
+'figure[class],figcaption,img[src|alt|class|style],oembed[url],' .
-$config->set('HTML.DefinitionRev', 1);
+$config->set('HTML.DefinitionRev', 2);
 // ...
+$def->addElement('oembed', 'Inline', 'Optional: #PCDATA', 'Common', ['url' => 'URI']);
```

There's a reason I bumped `DefinitionRev`. Purifier caches element definitions on disk, and this value is part of the cache key. If you change a definition and leave the value alone, the old cache can be reused.

On the public page, I widened the existing card function so it also finds `oembed` blocks. It checks the 11-character video ID from the URL with a regex and builds the card markup fresh from that ID only. Since the saved HTML isn't output as is, the sanitizer's allow list stays the same, with no iframe. An `oembed` that isn't YouTube has no way to be shown, so it's removed.

```mermaid
flowchart LR
    A[Editor media embed] --> B[Save oembed url only]
    B --> C[Sanitizer: url must be a URI]
    C --> D[Render: verify video ID]
    D --> E[Thumbnail card]
    E -->|click| F[Create nocookie iframe]
```

The iframe is created by a browser script when a visitor clicks the card. This flow is the same as the card feature from two months ago, so a card made by pasting a URL and a video added with the button look the same.

## What I checked and what's left

I wrote one CLI test. Without a DB, it loads only the sanitizer and the render function and checks that `oembed` survives saving, that `javascript:` URLs and iframes are removed, that the block becomes a card, that a non-YouTube `oembed` is removed, and that the first video ID used for list thumbnails is correct.

For the browser, I used headless Chrome. When I added media to a research post and saved it, the card appeared on the public page in both KO and EN, and no `oembed` was left in the HTML. When I reopened the edit screen, the editor restored the video widget. The editor is shared, so notices got the same button too, and I made the notice detail page go through the same render function.

While testing, I found one thing the docs got wrong. At first I wrote in the user guide that "a URL inside a sentence stays a normal link." But when I actually pasted a URL in the middle of a sentence, the editor turned it into a video on the spot and split the paragraph in two. Pressing Ctrl+Z right after pasting brings back the URL text, so I rewrote the guide to match that behavior.

There are things I gave up. Video sites other than YouTube can't be embedded. A saved body shows its video only through the render function, so any new place that outputs the body has to use it too. I haven't confirmed playback in a real person's browser yet (in headless, the player looked black). It also hasn't been deployed to the production server yet.
