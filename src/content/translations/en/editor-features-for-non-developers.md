---
title: "Shrinking and regrowing columns left everything in one column: five editing features fixed through a non-developer's eyes"
description: "After a report that changing the column layout could only be put back with undo, I looked for more places where a non-developer gets stuck. This covers why I built column restore, empty-cel…"
translatedFrom: 2026-12-21
source: obsidian
---

I shrank a column layout from three columns to one and then grew it back to three, and every part was still sitting in one column. The only way back was undo. After that report, I decided to look for more places where someone who isn't a developer would get stuck.

> **Summary**
> Problem: in column layouts, empty cells, background photos and links in text, a non-developer either couldn't get what they wanted or couldn't tell what to do next.
> Built: column restore, empty-cell hints, photo drag and drop, a default that makes text light when you add a background photo, and links inside text.
> Checked: each feature has browser tests, and I ran the full suite before pushing (local Chromium). I could not check dragging a file with a real mouse.

## How I found where people got stuck

I split the review across three AI agents. Two read the properties panel code and the structure-editing code, and one clicked through the screen like a person. I reproduced each candidate myself and kept only the real ones. The implementation was also done by AI coding agents; I decided what to fix and in which direction.

Eleven of them were small things fixed right away. This post covers the five that needed new behavior.

## Growing the columns again puts parts back where they were

The cause was in the function that shrinks columns. It moved the parts from the disappearing columns to the end of the last remaining column, and nothing moved them back when the columns grew again. Moving them instead of deleting them was right, but it forgot where they came from.

So when it moves parts, it now remembers which parts came from which column, and when that column comes back empty, it returns them. Below is a shortened version of the real code; the Korean names are stand-ins for explanation.

```diff
+// column name → ids of parts moved to another column when shrinking. Remembered only while editing, never saved.
+const memory = new Map<string, MovedCells>();
+
+for (const col of columns.slice(0, n)) {
+  const ids = moved[col];
+  if (!ids || next[col].length) continue; // only into columns that came back empty
+  next[col] = 지금_있는_부품중(ids);       // skips parts deleted in the meantime
+}
+for (const col of columns.slice(n)) moved[col] = 줄어드는_칸의_id들(col);
 return collapseColumns(next);
```

I kept this memory out of the saved document so the save format would not change. That has a cost. After a page reload the memory is gone, and growing the columns leaves everything in one column as before. Parts moved to another row in the meantime are not brought back either.

## Empty cells show "+ add part"

After splitting into columns, an empty cell was just a gray box. If you didn't know you had to drag from the list on the left, there was nothing you could do. Now an empty cell shows a hint and a button, and the part you pick goes into that cell and is selected right away.

Below is the "before adding a background photo" screen from the next section. The empty cell on the right shows the hint and the button.

<img src="/images/vault/page-editor-bg-photo-before-002e65f0.png" alt="Editor screen with a + add part button in an empty cell" loading="lazy" />

The hint is a layer drawn over the canvas, so it does not appear in the public HTML. For the same reason, a slide with no photo shows a hint only in the editor.

## Adding a background photo makes the text light

When you added a background photo to a section, the black text stayed on top of the photo. To make it readable you had to pick an overlay color and a section color separately, and a non-developer can hardly know those two settings do that job.

So the first time a background photo goes in, a black overlay (default strength) and the darkest section color go into the same change. With a dark section color, the text turns light.

<img src="/images/vault/page-editor-bg-photo-after-a24e7f9f.png" alt="Section where adding a background photo laid an overlay and turned the heading and text white" loading="lazy" />

Because it is one change, a single undo removes the photo, the overlay and the section color together. Sections that already have an overlay color or a dark section color are left alone. It works the same whether you upload from the panel or drag the photo in.

Something was given up. It doesn't measure whether the photo is light or dark and always puts in the same values. On a very dark photo, the overlay may be more than needed.

I first put this default function in the styling fields file. Then the photo drag-and-drop code, which ships on the first screen, pulled that whole file in, and the first-screen bundle grew to 338.3KB (limit 340KB). Moving just the function into a small file brought it back to 334.7KB (`pnpm measure`).

## Photo files just get dragged in

You can now drag photo files straight onto gallery cells, slides and an empty section background. In a gallery it replaces a cell's photo or adds new cells (up to 24). In a slider it replaces the slide being shown or adds new slides (up to 10).

Where you are about to drop, a label shows what will happen. Even if you drop several photos at once, one undo removes them all.

When you replace a photo, the old photo's description (alt) is cleared and you're told "this photo's description is empty". I added this at first and then reverted it. More than 11 existing tests assumed "the description stays when you replace the photo" and found photos by their description text. A stale description that doesn't match the new photo was the bigger problem, so I decided to bring it back, and changed the tests to find photos by id.

## Links inside headings and text

Buttons could carry links, but words inside text could not. Now you select text and press the "link" button in the formatting toolbar or Ctrl+K, and a dialog opens.

<img src="/images/vault/page-editor-text-link-dialog-989f703b.png" alt="The link dialog with another site selected and an address entered" loading="lazy" />

The dialog reuses the picker from button links. You pick one of my pages, another site, phone or email, and the same function checks the address. A link to one of my pages is saved as a menu number, like buttons (part 9). Clicking a link while editing does not open a new window; it selects that link for editing.

The problem I hit while adding this dialog, two dialogs opening and the button that kept detaching, is in part 15.

## What I checked and what remains

Each feature has browser tests, and column restore also has unit tests. In the full run before the push, 513 tests passed and 2 failed. The two failures were pixel comparison tests that found the photo by its old description; after fixing them I reran that file and it passed.

| Check | Result |
| --- | --- |
| Unit tests | 789 passed |
| Full browser suite | 513 passed, 2 failed then fixed and passed on rerun, 3 skipped |
| First-screen static bundle | 334.7KB, limit 340KB |

All of this ran in local Chromium. Dragging a file with a real mouse is simulated in the tests, so I could not confirm it.

Some things remain. Dragging a section prints a Puck error in the browser console, though the drag works. Dropping a dragged section between other sections sometimes takes two undos. Rewriting menu-number links in text into real addresses at visit time is on the list to hand to the server owner.
