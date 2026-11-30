---
title: "Proven libraries instead of homemade regex: defending editor HTML and uploaded images"
description: "Product descriptions are written by admins in a rich text editor and rendered as raw HTML on the public site, which makes that HTML an attack surface. This post covers sanitizing at three boundaries with allowlist-based libraries, blocking Base64 images, and validating uploads by their actual content instead of headers."
translatedFrom: 2026-11-28T11:18:33.755Z
---

Product detail descriptions are written by admins in an editor, and the public page outputs that HTML as is. That means the HTML admins enter is an attack surface. If even one regional manager account is compromised, or an admin innocently copies and pastes from somewhere strange, scripts can slip in.

This post covers how I defended that HTML and the images the editor uploads. The code is simplified in places for explanation.

## Once at every boundary

HTML crosses three boundaries: when it enters the editor, when it's saved on the server, and when the server sends it out in a response. Guard only one, and another gets through.

- The editor sanitizes everything that goes into it: initial content, content changed from outside, and pasted content.
- The server sanitizes and validates before saving.
- The server sanitizes again when sending a response.

The third one matters. There may be HTML that was saved before this protection existed. Sanitizing once more at response time means old data goes out safely too.

## Allowlists and parsers, not regex

Building HTML sanitization yourself with regex is risky. The HTML browsers accept is far more forgiving than a regex imagines, so variants you thought you'd blocked keep showing up.

So I picked maintained libraries: `sanitize-html` on the server and `DOMPurify` for the editor in the browser. Both read HTML with a parser and keep only what's allowed.

The allowlist looks like this.

```ts
sanitizeHtml(value, {
  allowedTags: ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'a', 'img', 'table', /* ... */],
  allowedAttributes: {
    '*': ['class', 'style'],
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['http', 'https'] },
  allowProtocolRelative: false,
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }),
  },
});
```

Every tag and attribute not on the list disappears. `script`, `iframe`, event attributes like `onclick`, and `javascript:` URLs were never allowed, so none of them survive. For styles, only alignment values are allowed. Links are forced to carry `rel="noopener noreferrer"`.

## Strict on save, quiet on read

The same sanitize function is used in two modes.

- On save, it runs in validation mode. Problems come back as errors. It rejects a body over 64KB, more than 20 images, or image URLs that are `data:` or `blob:`.
- On response, it only sanitizes. It raises no errors and quietly filters out the dangerous parts.

Raising errors at save time tells the admin what's wrong, and not raising errors at response time is because posts that are already saved must not suddenly fail to open.

## Why I blocked Base64 images

By default, when you paste an image, the editor turns the file contents into a string and embeds it directly in the body. That causes two problems: the body grows fast, and it bypasses the upload validation we built entirely.

So I turned off the editor's default behavior and routed file selection, pasting, and dragging all through the upload API. Once the upload finishes, its URL goes into the body. While an upload is in progress, saving and changing regions are blocked, so a state where the URL hasn't been filled in yet can't be saved.

## Uploads look at content, not headers

The image upload handler distrusts three things: the size header, the file extension and MIME string, and the file itself.

First, count the size while reading the request body. Even if the `Content-Length` header is missing or false, reading stops once the limit is exceeded.

```ts
while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  size += value.byteLength;
  if (size > limit) {
    await reader.cancel();
    return null;
  }
  chunks.push(value);
}
```

Second, determine the format from the file contents. The format comes from reading the actual bytes with an image library, not from the extension or the MIME string the client sent. Files that are images in name only get caught here.

Third, product images are actually decoded and rebuilt. Only resolutions up to 25 million pixels are accepted, and animated images are rejected. Images that pass are converted to WebP with a maximum width of 1920px and saved.

```ts
const image = sharp(buffer, { limitInputPixels: 25_000_000, failOn: 'warning' });
const metadata = await image.metadata();
if (!['jpeg', 'png', 'webp', 'gif'].includes(metadata.format || '') || (metadata.pages || 1) > 1) {
  return reject();
}
buffer = await image.rotate().resize({ width: 1920, withoutEnlargement: true })
  .webp({ quality: 85 }).toBuffer();
```

A rebuilt image doesn't inherit anything odd from the original. Images with an enormous pixel count, like decompression bombs, are caught by the pixel limit before conversion.

## What got stuck in testing

The internal parser used by the new sanitize library is ESM-only, so Jest couldn't load it at first. Real Node execution and the build were fine; only the test environment had the problem.

The easiest path was downgrading the library, but I didn't. Downgrading a security library for the sake of tests gets priorities backwards. Following the official Jest docs, I turned on the VM modules flag to fix the test side, and then the tests passed.

## How I verified it

Separately from the unit tests, I ran the real upload handler and editor through scenarios. These were one-off scripts, so I didn't keep them in the repository.

- For uploads I checked eleven cases: oversized files, requests with spoofed headers, files that are images in name only, SVG, too many pixels, animated images, missing permissions, normal conversion, and that rejected requests aren't saved.
- For the editor I checked that malicious HTML coming in as initial content or via paste is removed, that Base64 disappears, that file selection, pasting, and dragging turn into upload URLs, and that saving is blocked during uploads.
- I checked both the regional manager screen (narrow width) and the super admin screen (wide width).

## What I gained and what I gave up

The gain is that all three boundaries follow the same allowlist. Even old data is sanitized at response time, and uploads don't trust names or headers. I used proven libraries instead of homemade rules, and when tests got stuck I fixed the test environment instead of downgrading the library.

There are also costs.

- Existing external image URLs are kept after sanitizing, for compatibility. The server doesn't download them itself, so it can't guarantee the actual size of the external originals.
- Animated images aren't supported. The user gets a notice and the upload is rejected.
- Sanitizing in the browser is a convenience. I treat the server side as the real line of defense and designed around it.

---

*This post was originally published on Velog on 2026-11-05. Original (Korean): [직접 만든 정규식 대신 검증된 라이브러리로, 에디터 HTML과 업로드 이미지 방어](https://velog.io/@du-log/직접-만든-정규식-대신-검증된-라이브러리로-에디터-html과-업로드-이미지-방어)*
