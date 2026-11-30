---
title: "Pasting from Word turned every space into &nbsp;, so lines wouldn't wrap"
description: "Pasting an official document into the admin editor produced one unbroken block of text, because Word's HTML splits every word into a span and uses non-breaking spaces. I unwrapped attribute-less spans and replaced &nbsp; in text with regular spaces, after first stripping formatting without breaking copy and paste inside the editor."
translatedFrom: 2026-11-27T21:12:52.125Z
---

When I pasted an official document into the admin screen's editor, the body ran together as one block. The public pages use `word-break: keep-all`, so text that can't wrap could overflow off the screen.

> Problem. HTML produced by Word splits each word into a `span` and uses `&nbsp;` for spaces, so lines don't wrap.
> Fix. In the paste cleanup, I unwrapped attribute-less `span`s and replaced `&nbsp;` in text containing characters with regular spaces.
> Result. In one captured official document, `&nbsp;` went from 231 to 17 (from a harness measurement on November 3; I didn't keep the sample, so I can't measure it again now).

## I started with stripping formatting

The editor is CKEditor 5 v43.3.1. The first request was to keep formatting like font and size from coming along on paste.

HTML from Word or Hangul (the HWP word processor) comes loaded with `style` and `class`. Testing with HTML I got by actually copying a Hangul document, 247 `style`s went to 0 and 119 `font-family`s went to 0. The character count was 885, the same as plain text (`text/plain`), and the 53 cells of 2 tables, their merge attributes, and 4 bold spots remained.

The order of stripping mattered. `font-weight` on a `span` is something the editor converts to bold (`strong`), so stripping attributes first makes the bold disappear too. So I converted bold, italic, and underline to tags first, then stripped attributes.

For alignment I kept only center and right, because from Hangul every paragraph comes in justified.

## The first implementation broke copying inside the editor

The first implementation, meant to clean only external documents, also stripped content copied inside the editor by the same rules. I confirmed through actual testing that image captions, alignment, and tables broke.

I made copying or dragging inside the editor leave a marker on the data, and on paste, cleanup is skipped if the marker is present. The marker is a single separate MIME type put into `dataTransfer`. This is a simplified version.

```javascript
view.document.on('clipboardOutput', (evt, data) => {
  data.dataTransfer.setData(EDITOR_ORIGIN_TYPE, '1');
});

// Paste cleanup applies only to external data without this marker
if (data.dataTransfer.getData(EDITOR_ORIGIN_TYPE)) return;
```

## Retrying with a real official document turned up two more issues

I reproduced it by capturing an official document I'd received. It was a Word document converted from Hangul, and there were two causes.

First, every space was `&nbsp;`. Word splits each word into a `span` and sends spaces as `U+00A0`. This had nothing to do with formatting removal; the same thing happened with plain `PasteFromOffice`.

Second, one table didn't come in. That table was a Word text box. A text box is a shape, not a table, so Word puts its content inside a VML comment and exports a table containing a single image instead.

The browser discards the comment, and the image was a `file:///` path on the PC that created the document, so once I removed it, only an empty table was left. I handled these two like this. One part is simplified.

```javascript
// &nbsp; in text that has characters becomes a regular space (\xa0 is U+00A0)
const text = /\S/.test(joined) ? joined.replace(/\xa0/g, ' ') : joined;

// Unwrap spans with no attributes so spaces between words don't get split off separately
if (element.name === 'span' && ![...element.getAttributeKeys()].length) {
  writer.unwrapElement(element);
}
```

A table left empty after removing the image is deleted entirely if it has no text. Only tables that had an image are affected.

| Item | Before fix | After fix |
| --- | --- | --- |
| `&nbsp;` | 231 | 17 (the rest are empty paragraphs, etc.) |
| Empty table with only an image | Present | Removed |
| Normal table | Inserted | Inserted, 1 |

I measured with a Chromium harness that pastes one captured official document into the editor. On the current file I only reran `node --check` and confirmed it passes.

I didn't verify pasting through the OS clipboard in a real browser, then saving and reopening.

## What I couldn't fix, and why this isn't security

I couldn't recover the content inside the text box. The only option is to convert it to a table in the original and copy that. Hangul's images are in WMF format, and converting them would need a new package or server tool, so I decided images should be uploaded with the image insert button.

This cleanup is a convenience feature. Security is handled by running HTML Purifier on the server right before saving, and I treat the editor-side handling as bypassable. I also confirmed in PHP that the server sanitizer removes an `img` without `src` entirely.

Original formatting like font, size, color, table size, and justified alignment no longer comes along. Instead, content follows the CSS of the editor and the public body.

---

*This post was originally published on Velog on 2026-11-09. Original (Korean): [Word에서 붙여넣었더니 공백이 전부 &nbsp;여서 줄바꿈이 안 됐어요](https://velog.io/@du-log/word에서-붙여넣었더니-공백이-전부-nbsp여서-줄바꿈이-안-됐어요)*
