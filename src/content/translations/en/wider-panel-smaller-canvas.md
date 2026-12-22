---
title: "Widening the properties panel made the canvas smaller"
description: "I was told the right properties panel was so narrow that inputs got cut off, so I widened its default width. The canvas zoom dropped by 5 to 7 points in exchange, and while measuring that I…"
translatedFrom: 2026-12-22
source: obsidian
---

"Don't you think the right panel is so small that the inputs get cut off?" I heard this the day after adding the business hours table in part 18. When I opened it, the time fields really did show only "09:0".

> **Summary**
> Problem: the right properties panel was 274px in a 1280px window, so panels with several fields on one row (business hours, link picker) got cut off.
> Decision: widen the panel's default to 340 to 400px, and wrap rows with a container query when the panel is still narrow.
> Cost: for a first-time user the canvas zoom dropped by 5 to 7 points depending on window width (80% to 74% at 1440px).

## Background

This editor is built on Puck. The middle is the canvas that draws the page, the left is the parts list, and the right is the properties panel for the selected part. Puck sets the panel width by window width: 274px at 1198px and up, 290px at 1398px and up, 320px at 1598px and up.

Puck's own fields take a full row each, so that width is enough. The business hours panel, though, puts five things on one row: day, opening time, a tilde, closing time, and a closed checkbox. Here it is in a 1280px window.

<img src="/images/vault/panel-hours-cut-1280-43c4031d.png" alt="Business hours panel in a 1280px window where the time fields show only 09:0 and the rest is cut off" loading="lazy" />

## Options

| Option | Upside | Downside |
|---|---|---|
| 1. Wrap rows in each panel | Canvas stays the same | Every panel needs its own fix, and fields grow taller so there is more scrolling |
| 2. Widen the panel default | Every panel improves at once | The canvas gets narrower and its zoom goes down |
| 3. Both | Wide panel in wide windows, wrapping in narrow ones | Two places to maintain |

Canvas zoom is a value I had been guarding separately. After running into canvases that looked too small in laptop windows, I measured zoom per window width in E2E and set lower bounds (such as at least 72% at 1366px). Widening the panel was certain to hit those bounds.

## Decision and reasons

I chose option 3. The default width changes through Puck's CSS variable.

```css
/* A width the user dragged takes precedence */
@media (min-width: 1198px) {
  div[class*="PuckLayout-inner_"] {
    --puck-sidebar-right-width: var(--puck-user-sidebar-right-width, 340px);
  }
}
/* 360px at 1398px and up, 400px at 1598px and up */
```

When the user drags the panel edge, Puck puts that width in `--puck-user-sidebar-right-width` and remembers it in the browser. I put it first in `var()` so it wins. Only the default changes; anyone who already set a width keeps it.

Here is the same panel after widening.

<img src="/images/vault/panel-hours-wide-1280-a130c621.png" alt="After widening, in a 1280px window, the time fields show 09:00 AM and 06:00 PM in full" loading="lazy" />

Windows narrower than 1198px keep Puck's default width (256px). There, the business hours row becomes two rows through a container query. It keys off the panel's inner width rather than the window width, so it also works when the user drags the panel narrow.

```css
.hours-days { container-type: inline-size; }
@container (max-width: 300px) {
  /* Move the day and closed checkbox up, keep only the two time fields below */
  .hours-name { grid-column: 1 / -1; }
  /* The clock icon covers the text, so hide it when narrow */
  .hours-time::-webkit-calendar-picker-indicator { display: none; }
}
```

<img src="/images/vault/panel-hours-wrap-1024-80b463a4.png" alt="Business hours panel in a 1024px window with the day and closed checkbox on the top row and the 09:00 AM and 06:00 PM time fields below" loading="lazy" />

With the clock icon hidden the time can still be edited with the keyboard. But picking a time by clicking the icon is gone in the narrow panel.

### Measuring zoom again

As soon as I changed the width, the laptop canvas E2E failed. These are the values I measured again per window width (first-time user, PC canvas zoom).

| Window width | Before | After |
|---|---|---|
| 1024 | 51% | 51% |
| 1280 | 68% | 63% |
| 1366 | 75% | 70% |
| 1440 | 80% | 74% |
| 1536 | 87% | 82% |
| 1600 | 65% | 58% |
| 1920 | 90% | 83% |

1024px is unchanged because I didn't touch Puck's default (256px) at that width. After showing this table, we decided to accept the 5 to 7 point drop, and I lowered the test bounds to at least 68% at 1366px and at least 80% at 1920px.

### 1600px was smaller than 1536px

One row in the table is odd. A 1600px window is wider than a 1536px one, yet its zoom is much lower at 58%. Even before widening it was 65%, below 1536px's 87%.

The cause was the left panel. I had set the left parts list to start open in windows 1600px and wider, and closed in narrower ones. At 1600px both panels were open, so the canvas was actually narrower. It had nothing to do with the panel width; it was an existing problem that became visible when I widened the panel.

```diff
- const NARROW = "(max-width: 1599px)";
+ const NARROW = "(max-width: 1919px)";
```

Now the left panel starts closed up to 1919px. The left tab bar remains, and clicking it opens the panel. Measuring again after the change gave 83% at 1600px, 99% at 1800px, and 100% at 1919px. But 1920px, where the left panel opens, is 83%, so the step where a wider window gets a smaller canvas moved to 1920px. Removing it would mean touching the left panel width too, so I left it for now.

## Other fixes in the same batch

While looking at the panel I fixed a few other things. The floating buttons (part 18) are now drawn on the canvas too, so you can see their real position while editing. Clicking them opens the site settings where they are edited. The Kakao button is yellow and the phone button is green, and the phone button is hidden on screens 1024px and wider, because a PC often can't place a call from a phone link.

Item titles that used to be cut at one line now show up to two lines. In the canvas below there are three floating buttons at the bottom right, and the question titles in the right panel wrap to two lines.

<img src="/images/vault/canvas-floating-buttons-e2f67c70.png" alt="Editor screen with a yellow button and two blue buttons floating at the right of the canvas footer, and the third question title in the right panel showing on two lines" loading="lazy" />

In the business hours table, closed days now use muted text, and today's row has a primary-color bar on its left.

## What I gained and what I gave up

Gained
- In windows 1198px and wider, panel fields are no longer cut off. Only the default changed and a dragged width is kept, so the user's choice isn't overridden.
- Narrow panels wrap rows by panel width, regardless of window width.
- I found that a 1600px window had a smaller canvas than a 1536px one. Without measuring zoom in tests I would have missed it.

Gave up
- 5 to 7 points of canvas zoom. At 1440px, 80% became 74%.
- The time picker icon in narrow panels.
- A step remains where zoom drops from 100% at 1919px to 83% at 1920px. I also haven't checked tapping the floating buttons on a real phone, or time fields growing longer like "오전 09:00" in a browser set to Korean.
