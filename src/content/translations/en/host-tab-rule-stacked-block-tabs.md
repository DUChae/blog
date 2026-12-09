---
title: "Why tabs that sat in one row in the preview stacked up only in the editor"
description: "The category tabs of a generated FAQ block sat in one row in the preview, but stacked one per line once the block went into our in-house web builder's editor. The cause was a .tab rule in t…"
translatedFrom: 2026-12-09
source: obsidian
---

I put an interior design company's FAQ block into our in-house web builder's editor, and its category tabs stacked vertically, one per line. In the admin page preview, the same block's tabs sat side by side in one row.

> **Summary**
> Problem: the same block's tabs stacked one per line, but only inside the editor.
> Cause: the editor's shared CSS rule `.tab { width: 450px; float: left; ... }` applied to the tabs inside the block as well.
> Fix: I changed the generation rules so each block uses class names with its own prefix, and sets display and width on buttons and tabs directly.

## Same block, different look

Here's the symptom. The block has four category tabs (all, consultation and quotes, construction process, aftercare), and the tab group is a horizontal flex row.

| Where | Tab layout |
|---|---|
| Admin page preview (iframe) | Four in one row |
| The block rendered on its own with Playwright (1440px wide) | Four in one row |
| The in-house web builder's editor | One per line |

On its own, the block looked fine. So I suspected the editor's environment rather than the block code itself.

## The markup was the same, and the culprit was the editor's CSS

First I took the whole DOM of the block inside the editor and compared it with the original. The structure was the same. The only inline styles the editor added to the tabs were two related to text selection and clicking, and nothing changed width or layout. If the markup is the same, what's left is styling.

When I picked one tab in the editor with the developer tools and looked at the applied rules, there was one rule the block didn't write. It came from the editor page's shared CSS.

```css
/* The editor page's shared CSS */
.tab {
  width: 450px;
  height: 40px;
  float: left;
  overflow: hidden;
  margin: 0;
}
```

This was the block's rule. The post-processing adapter had already put the block's own scope in front of every selector.

```css
/* The block's CSS (simplified) */
.ui-scope-5f067ecb .tabs { display: flex; flex-wrap: wrap; gap: 8px; }
.ui-scope-5f067ecb .tab  { padding: 12px 19px; border: 1px solid ...; border-radius: 100px; }
```

Put the two rules side by side and the reason shows. The block's selector is more specific, but that only counts for the properties the block wrote itself (padding, border and so on). The block never set width, so the editor's `width: 450px` survived. The tab group is a flex row with wrapping on, so 450px-wide tabs wrap one per line. `float: left` has no effect on flex items, so it isn't part of this symptom.

In part 14 I wrote about adding a scope to block CSS. That scope keeps the block's styles from leaking out or clashing with other blocks. It does nothing in the other direction: a host page rule that targets a common class name like `.tab` still reaches inside the block. The moment a block uses the name `tab`, it meets the host's rule.

## Making sure the names don't collide

I looked at three ways to fix it.

| Approach | Catch |
|---|---|
| Reset in the block's CSS every property the host might change | There's no way to know every rule the host has |
| Have the adapter rename the classes in every output | It affects screenshot conversion too, and scripts that read class names would need changes as well |
| Have the generation rules use a unique prefix per block | Nothing enforces that the model follows the rule |

This time I added the rule only to the automatic block generation instructions. Each block uses class names with a short prefix (like `fq-tab`), and buttons, tabs and links set display and width directly. With a prefix, the host's `.tab` doesn't match at all. Setting the width directly is for other host rules that might reach the element. As long as the host selector isn't more specific than the block's, the block's value wins.

```diff
 Block rules:
 - Minimum font size is 15px at every breakpoint, including captions, labels and mobile.
+- The block is inserted into an editor page that has its own CSS for common class names
+  (.tab, .tabs, .btn, .card, .container, .title ...). Give every class a short
+  block-specific prefix (e.g. "fq-tab", "fq-card") so host rules never match, and
+  explicitly set display and width on every button, tab and link you style.
```

I didn't patch the FAQ block I had already made. I deleted it and generated new ones.

## Result and what's left

I checked the three blocks made after the rule that are still in the production database. All three used a different prefix per block, like `sb-`, `ft-` and `sg-`, and none used a bare name such as `tab`, `card`, `btn`, `container` or `title`.

There are things I haven't confirmed. I haven't yet put a tab block made under the new rule into the editor to see that it stays in one row, because none of the three remaining blocks has tabs. And this rule is only an instruction, so nothing stops the model if it breaks it.

Screenshot conversion doesn't have this rule yet. If conversion output uses names like `.tab` or `.card`, the same thing can happen. Having the adapter add prefixes automatically would also mean changing the scripts that read class names, so I'll decide on that separately.
