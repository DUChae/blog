---
title: "I added a header, and a drag-and-drop test dropped into the wrong column"
description: "After a site header appeared on the canvas, a drag-and-drop E2E test that had been passing started failing. The cause was dnd-kit auto-scrolling when the pointer is in the bottom 20% of the…"
translatedFrom: 2026-12-16
source: obsidian
---

I merged the header and footer features that AI agent workers had built and ran the full E2E suite. One of 130 tests failed. It was a "drag a button under the feature list" test that had nothing to do with the header. The button did get inserted, but into the next column.

> **Summary**
> Problem: once a site header appeared above the canvas, the button in a drag-and-drop test landed in a different column.
> Cause: the drop target was pushed into the bottom 20% of the window, so dnd-kit scrolled the page during the drag.
> Fix: scroll the target to the middle of the screen before dragging. All 130 E2E tests passed (local Chromium).

## The header pushed the list down

I'm building this editor on top of Puck, an open source page builder. Puck uses dnd-kit for drag and drop, and the tests use Playwright to press and move the mouse directly. The failing test did this.

1. Press and hold "Button" in the component list.
2. Move it to the bottom edge of the feature list on the canvas.
3. Release, then check in the saved data that the button is in that column.

The only change was that a site header now rendered at the top of the canvas. The page content moved down by the header's height, and the feature list ended up near the bottom edge of the window.

## The page scrolled 157px during the drag

I traced what happened while the test moved the mouse. When the pointer reached the target, the window had scrolled by 157px. The test released at coordinates measured before the scroll, so a different column was already under that point.

The scrolling came from dnd-kit. In `@dnd-kit/dom` 0.4.0, `detectScrollIntent` treats 20% of the scroll area's height at the top and bottom as auto-scroll zones. When the dragging pointer enters one, it scrolls the page in that direction.

```js
// From @dnd-kit/dom 0.4.0 utilities.js (simplified)
const defaultThreshold = { x: 0.2, y: 0.2 };
const threshold = { height: rect.height * defaultThreshold.y };
if (y >= rect.bottom - threshold.height) scrollDown();
```

For a person dragging, this is very convenient. Drag toward the bottom of a list and it scrolls for you. For a test that measures coordinates first and releases there, it's a trap. Because of the header, the drop point moved into that 20%, and a scroll that never used to happen started.

```mermaid
sequenceDiagram
  participant T as Test
  participant D as dnd-kit
  participant W as Window
  T->>T: Measure the drop coordinates
  T->>D: Grab the button, move to the bottom edge
  D->>W: Pointer in bottom 20%, scroll down
  T->>D: Release at the measured coordinates
  D-->>T: The next column is already there
```

## Removing one CSS line made it pass, but I kept the line

To confirm the cause, I removed one CSS line that changes the canvas height. The test passed. But that line keeps the footer from overlapping the content, so it couldn't go.

This wasn't something to fix in the product. A real user watches the scroll while dragging and finds the drop spot again as the screen moves. So I made the test keep a rule instead: start dragging from a spot where scrolling won't kick in.

```diff
  // Drag a button to the end of the same column.
+ // If the drop point is in the bottom 20% of the window, auto-scroll moves it mid-drag. Scroll it to the middle first.
+ await list.evaluate(el => el.scrollIntoView({ block: "center" }));
  await dragPoint(page, await drawerItem(page, "버튼"), edgeOf(frame, listId, "after"));
```

After the fix, all 15 tests in that file passed, and the full E2E suite passed with 130 of 130.

## The next day, the same cause showed up from the other side

A day later I merged new card, accordion, and video components. This time the "drag in a video" test failed. The video block never appeared on the canvas.

This time it wasn't the drop spot that moved but the grab spot. With three more components, "Video" at the bottom of the list sat at the bottom edge of the window. The pointer was inside the auto-scroll zone the moment it grabbed. I treated it as the same cause and fixed it the same way, and the test passed. I didn't record exactly how the scroll played out.

The second time I fixed the shared helper that grabs components, not a single test. The same thing would happen every time the list grows.

```diff
  export async function drawerItem(page, label) {
-   const b = await page.locator("[data-puck-drawer-item]", { hasText: label }).boundingBox();
+   const item = page.locator("[data-puck-drawer-item]", { hasText: label });
+   await item.evaluate(el => el.scrollIntoView({ block: "center" }));
+   const b = await item.boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  }
```

The code is a shortened version of the real test helper. After this fix, all 180 E2E tests passed (local Chromium, 4.3 minutes).

| | First time | Second time |
|---|---|---|
| What changed | A header appeared above the canvas | Three more items in the component list |
| What fell into the 20% | The drop spot | The grab spot |
| Symptom | Dropped into another column | Block never created |
| Where I fixed it | One test | Shared helper |

## What I gained and what's left

What I gained is a rule: a test that drags by coordinates neither starts nor ends at the edge of the screen. The helper now guards the grab side. The drop side still has to be scrolled to the middle in each test. If something else appears at the top of the screen, the same failure can come back.

I also gave something up. The tests no longer cover the case where a user follows the scrolling screen and drops. I'm trusting dnd-kit and Puck that auto-scroll itself works.
