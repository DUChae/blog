---
title: "Every test passed, but there was no wave in the editor"
description: "CSS that shapes the top of a section into a wave showed up only on the public page. This covers the cause, one extra wrapper tag in the editor, and why a scroll effect never finished in the…"
translatedFrom: 2026-12-31
source: obsidian
---

I added an effect that shapes the top of a section into a wave. The unit tests passed and so did the browser tests. But when I picked the wave in the editor, nothing changed on the screen.

> **Summary**
> Problem: The wave edge did not show in the editing screen, and the scroll effect in the last section stopped before it finished.
> Cause: The selector relied on the tag structure of the public page, and the scroll range relied on the height of the screen.
> Result: Both are fixed, and I added browser tests that open the editing screen and the very bottom of a page.

This happened while building the effect library from [the previous post](/blog/effects-stored-by-name/). I left finding the cause and fixing it to an AI coding agent.

## I picked it and nothing happened

In the picture below, the top is before the fix and the bottom is after. In both, the wave is selected on the same section.

<img src="/images/vault/effects-edge-in-editor-33f3d248.png" alt="effects-edge-in-editor" loading="lazy" />

The same document showed the wave correctly when rendered as a public page. Customers choose while looking at the editing screen, so it could have looked like a broken effect.

## The editor had one more layer of tags

The wave has to overlap the section before it to be visible. The first section has nothing before it to overlap, so it had to be left out. For that I used a selector meaning "a section inside a parent that is not the first child".

I pulled out the tags of both screens and compared them, and the structure was different. The arrows show the nesting order.

```mermaid
flowchart LR
  subgraph Public page
    A[Page] --> B[div, second]
    B --> C[Section]
  end
  subgraph Editing screen
    D[Page] --> E[div, second]
    E --> F[div, always first]
    F --> G[Section]
  end
```

The editor wraps each section in one more `div` so it can be dragged. The section's direct parent is an only child, so it is always first. No section ever matched the selector.

It is also clear why the tests missed it. The unit tests only checked the CSS text, and the browser tests had no item asking whether the edge was visible in the editing screen.

## Count the page's children, not the direct parent

I changed the base to the direct children of the page, so it no longer matters how many layers deep a section is. The class names are changed here.

```diff
-div:not(:first-child) > .section[data-edge="wave"] {
+.page > :not(:first-child) .section[data-edge="wave"] {
   margin-top: -40px;
 }
```

I also added a browser test that picks the wave in the editing screen and checks that it overlaps.

Removing the editor's wrapper tag was another option. But drag and drop uses that tag, so I left it alone.

## The last section stayed faint after scrolling to the end

There was one more problem like this. An effect that makes text clearer as you scroll stopped before it finished in the last section. It happened on a tall screen, after scrolling to the end of the page.

At first I moved the end point a little earlier. Then I wrote a new test that opens the last section on a 1100px tall screen, and it failed with the text still faint.

The cause was writing the end point as `cover 28%`. `cover` is based on the height of the screen plus the height of the element. For a 50px piece of text on a 1100px tall screen, the math goes like this.

| End point | Scrolling needed | On a taller screen |
| --- | --- | --- |
| `cover 28%` | 322px | Grows with it |
| `entry calc(100% + 80px)` | 130px | Stays the same |

Below the last section there is only a short footer. If the page cannot scroll another 322px, the effect stops there too.

```diff
-animation-range: entry 40% cover 28%;
+animation-range: entry 40% entry calc(100% + 80px);
```

Now the effect ends once the element is fully on the screen and has moved up another 80px. On a page where the bottom padding and the footer add up to less than 80px, it may still stop short.

## Check what a passing test actually opened

After the fix, all of the new tests passed. They check that the edge is visible in the editing screen, and that five scroll effects finish in the last section on a 1100px tall screen.

With 89 effects, checking each one by eye is hard. So the tests put every entrance effect on one page and check that all of the content is visible at the end. They run in the normal state, with reduced motion on, and with scripts off.

I have checked this only in Chromium. I have not seen how the scroll effects look in Safari or Firefox.
