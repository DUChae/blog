---
title: "The screen moved when I only started a drag, and the scroll log was empty"
description: "Starting a drag pushed the canvas down. I suspected auto-scroll, but there were zero scroll events. The cause was a 32px gap, added only while dragging to make room for drops, that stacked…"
translatedFrom: 2026-12-28
source: obsidian
---

When I tried to drag a part in the editor, the screen itself moved. The drag library has auto-scroll built in, so I suspected that first, but the scroll log had nothing in it.

> **Summary**
> Problem: The moment a drag started, the sections in the canvas were pushed down. The lower the section, the further it moved.
> Cause: A 32px gap, added only while dragging to make room for drops, stacked up once per section.
> Result: I scroll the canvas by the amount the gaps add, and the section in view now stays where it was before the drag (measured in local Chromium).

## Sections shifted the moment a drag started

The canvas lives in an iframe, with sections stacked vertically inside it. Grabbing the handle of a section or part and moving it slightly was enough to make the screen drop.

When the thing you grabbed slips away from under your hand, you have to find your drop spot again. The design also meant the sections would shift once more on release, when the gaps went away.

## Zero scroll events, but the document grew by 224px

I loaded a page with 6 sections and recorded scroll events in the outer page and the canvas, section positions, and document height during a drag. These are the values from the first measurement, with the scroll at the top.

| Recorded | Before the drag | During the drag |
| --- | --- | --- |
| Scroll events | none | none |
| Canvas document height | 2,539px | 2,763px |
| Position of the first section | 90px | 122px |

Nothing had scrolled. The content had become longer. The extra 224px is 7 times 32px. With 6 sections, that matches 2 paddings at the top and bottom plus 5 gaps between sections.

That 32px was a value I had added on purpose earlier. It is CSS that opens a gap only while dragging, so that a part can be dropped between two sections. The code below is renamed and simplified.

```css
/* added only while dragging */
.section-list { padding: 32px 0; }
.section-list > .section + .section { margin-top: 32px; }
```

The gaps add up from the top. While writing this post, I injected the same CSS again and measured how far each section moved.

| Section | 1st | 2nd | 3rd | 4th | 5th | 6th |
| --- | --- | --- | --- | --- | --- | --- |
| Shift | 32px | 64px | 96px | 128px | 160px | 192px |

The values were the same with the page scrolled down by 600px. The browser was not adjusting the position for me.

## I kept the gaps and scrolled by the amount they added

Without the gaps the screen would stay still, but nothing could be dropped between sections. The drag library I use treats section padding as the inside of the section, so dropping between them needs a real gap. I kept the gaps and chose to undo the shift.

The method is simple. Measure the position of an anchor section, add the gaps, measure again, and scroll by the difference.

```diff
- {isDragging && <style>{dragCSS}</style>}
+ function keepInPlace(doc, change) {
+   const anchor = sectionBeingDragged(doc) ?? sectionNearCenter(doc);
+   const before = anchor.getBoundingClientRect().top;
+   change();
+   const moved = anchor.getBoundingClientRect().top - before;
+   doc.defaultView.scrollBy({ top: moved, behavior: "instant" });
+ }
```

The anchor is the section that contains the dragged item. When a new part is dragged in from the list on the left there is no such section, so I use the one closest to the center of the screen.

The `<style>` that used to be in JSX is now attached directly inside `useLayoutEffect`. Adding the gaps and scrolling must both finish before the screen is painted, or you would see the section jump and come back.

```mermaid
flowchart LR
  A[Drag starts] --> B[Measure the anchor section]
  B --> C[Add the 32px gaps]
  C --> D[Scroll by the shift]
  D --> E[Paint]
  E --> F[Drop]
  F --> G[Remove the gaps and adjust the same way]
```

The same function runs when the gaps are removed.

## The section in view stays in place

I measured the same page again after the fix. Section positions are measured from the top of the screen.

| Dragged item | Scroll | Anchor section position |
| --- | --- | --- |
| New heading from the list, at the top | 0 → 64px | 458 → 458px |
| New heading from the list, 1,200px down | 1,200 → 1,360px | 362 → 362px |
| Heading inside the 5th section, 1,300px down | 1,300 → 1,460px | 262 → 262px |

I also tried dropping into a column, dropping between sections, and reordering sections in the browser, and each item landed where I dropped it.

What I gave up is the other sections. Only one section stays in place, and the ones above and below it still spread apart a little. The gaps have to be visible, so I could not hold everything still.

This fix has no automated test yet. The table above comes from a measurement script, and I have not run the full browser test suite since this change. I left the implementation and the measurements to an AI coding agent.
