---
title: "A third editing layer on a screen that already ran two: coexistence rules and the features I deleted"
description: "A third editor on a screen that already ran block drag and AI revision: reading their five state classes read-only, the 40px retain zone, and six deleted features."
translatedFrom: 2026-09-29
source: obsidian
---

When I was building the editor I thought of it as adding features. Counting commits at the end, the places where judgment actually mattered were mostly "what I did not touch" and "what I deleted".

This post finishes the collision story I set up in part 1: the block drag and AI revision already running on the same screen, and the features I built and then removed.

> **Summary**
> Situation: this screen already had another developer's block drag and AI revision, and both track their state in element classes.
> Decision: read those classes only, and keep our UI alive for 40px even when the mouse leaves the element.
> Deleted: drag-to-insert text, style copy, pre-publish check, the spacing and element-structure panels, the color and font-size text inputs, and cleanup of AI results (rolled back). The buttons, events, CSS, and checks went with them.
> Kept: user CSS already saved, the A−/A+ text size, autosave and restore. These three leave the user's work in place even when the feature disappears.

## I was the third editor

This screen already had two editing features. One is block-level drag sorting, the other a modal that rewrites a whole block with AI. Both were built by other people and manage their own state in a file of over 1,400 lines.

What I built was a third editor on top of them. The first goal was not "the new feature runs well" but "the two features already there still run as before".

| Feature | How it tracks state | What we did |
| --- | --- | --- |
| Block drag | Toggles five classes on `.blockListDiv` | Only observe class changes |
| AI revision | Keeps state only inside its own modal | Clean up only our UI when it opens and closes |
| Our editor | Tracks selection, drag, and settings separately | Prefix every class and attribute with `ve-` |

The prefix was not about looks. With three features running in the same document, the moment names collide nobody can predict which side wins.

## I only read the classes

Our editor has to know whether editing is currently possible to show the overlay and handles. But I could not see the callback that reports editing state.

So I read the signals already on the screen. The block feature was toggling five classes each time editing turned on and off.

```javascript
// In the real code I stripped the internal class names and kept only the skeleton.
const blockWrap = document.getElementById('blockWrap');
const EDIT_ON = ['block-toolbar-open', 'block-toolbar-pinned', 'block-toolbar-focus',
                 'block-selected', 'block-dragging'];

const isEditing = ($block) => EDIT_ON.some((name) => $block.hasClass(name));

// Re-judge whenever any one of the five classes changes. We read, never write.
new MutationObserver((mutations) => {
  for (const m of mutations) {
    if (m.type !== 'attributes' || m.attributeName !== 'class') continue;
    const $block = $(m.target);
    if ($block.hasClass('blockListDiv')) refreshBlock($block);
  }
}).observe(blockWrap, { attributes: true, attributeFilter: ['class'], subtree: true });
```

I used the observation in one direction only. If we started writing those five classes, the two features would tread on each other's state and the UI would flicker. Read-only, none of that happens.

## Reaching for the handle turned editing off

Here the real collision happened. The existing code turns the state off when the mouse leaves the block. Our handle floats outside the block, so on the way to grab the handle the mouse leaves the block, and at that moment the existing code decides "editing over". Our UI disappeared with it.

It happened every time the pointer crossed the empty gap between the element and the button. The button vanished before it could even be reached.

I blocked it in three steps.

| Step | What it does | Why |
| --- | --- | --- |
| Retain zone | Keep the target while the pointer is inside the rectangle connecting the element's rectangle and our button's rectangle | Creates a path to the button |
| Coordinate limit | In the static state, clip the handle coordinates to the screen and the target boundary | Reduces handles straying outside the block and dragging the mouse along |
| Ignore state | Ignore existing state changes while dragging | The UI must not turn off mid-drag |

The retain zone is not the union of the two rectangles but a narrow corridor connecting them. Take the union and you can no longer select other elements that sit between them.

```javascript
function isOnHoverControls(x, y) {
  if (!currentHoverEl) return false;
  const rect = currentHoverEl.getBoundingClientRect();
  return [$handle, $label, $fontSize, $layoutToggle, $mediaResize].some(($control) => {
    if (!$control || !$control.is(':visible')) return false;
    const box = $control[0].getBoundingClientRect();
    if (containsPoint(box, x, y, 4)) return true;
    // Keep only the corridor between the element and the button. The margin is 4px.
    return containsPoint({
      left: Math.min(box.left, rect.left), right: Math.max(box.right, rect.left),
      top: Math.min(box.top, rect.top), bottom: Math.max(box.bottom, rect.top)
    }, x, y, 4);
  });
}
```

Scrolling was handled separately. While scrolling I hide only the buttons and keep the border, then redraw 120ms after the scroll stops. Rebuilding the overlay on every scroll event feels like your hand is shaking.

With those three things in place, 14 overlay regression checks passed. The items are things like "the target is retained while the mouse moves onto the handle", "the handle stays even when the state class turns off during a drag", and "coordinates are not recomputed across 60 scrolls".

## Features I built and then deleted

When requirements change, deleting a feature is right. The problem was how to delete it. Hide only the button and the events, utility functions, CSS, and checks remain. The next person assumes the feature is still there and touches all of it whenever they change something.

So deletion always went in the same order: the button on screen, that button's events, the dedicated functions, the dedicated CSS, and the check items that verified that feature.

| Deleted feature | Why | What went with it | Deliberately kept |
| --- | --- | --- | --- |
| Drag-to-insert text areas | A later requirement changed to something else | Plugin, modal, toolbar button, translation strings, dedicated CSS | Move handle of free text boxes already saved |
| Style copy and paste | Not needed now | Settings UI, events, copy function | The PC rule save path |
| Pre-publish check | The checks were right but the answer did not belong on that screen | Button, async checks, iframe checks, status text | Autosave and restore |
| Spacing editing, spacing display, element-structure panel | The user went with the corner controls instead | The eight spacing marker boxes, structure panel, selection sync | Saved spacing CSS, the existing bottom selection tool |
| Color text input and font-size input | A−/A+ on the overlay was enough | The inputs, mobile field mapping | A−/A+ and the PC rules |
| Cleanup of AI revision results | Too many things to consider, so I held it | Only our cleanup code | The original AI revision code, untouched |

The last row needs more. I built code that cleaned up AI-revised results to our own standard right before saving. But doing that can make the result we asked the AI for differ from the result that gets saved. Changing the HTML the AI produced ultimately meant adding one more judgment to the chain. On request I rolled back only our code and did not change a single line of the other developer's AI revision code.

### Two rules I kept while deleting

First, **deleting code and deleting the user's result are different things**. Even after removing the spacing editing feature, the CSS already saved with that feature stayed. If a post changes because a feature disappeared, that is not deletion, it is damage.

Second, **deleting the checks too has a cost**. Keep the checks for a deleted feature and you keep maintaining dead code; delete them and reviving that feature means rebuilding the checks first. I chose to delete. If there is a point I will regret later, I'm noting it here.

### A deletion that does not stay done

Removing the duplicate button from the legacy toolbar did not stay done. The core might recreate it later, or adding tooltips later changed the name. So I made the deletion a watcher too.

```javascript
const CODE_LABEL = /^(코드(미리보기|보기|편집|수정)|code(view|preview|edit))/i;

function removeDuplicateCodeButtons(toolbar) {
  toolbar.querySelectorAll('button').forEach((button) => {
    const labels = [button.title, button.getAttribute('data-original-title'),
                    button.getAttribute('aria-label'), button.textContent];
    if (!labels.some((label) => CODE_LABEL.test((label || '').replace(/\s+/g, '')))) return;
    const group = button.parentElement;
    button.remove();
    // Clean up button groups left empty.
    if (group !== toolbar && group.matches('.btn-group') && !group.children.length) group.remove();
  });
}

// Handle both the buttons already there and the ones that appear later.
new MutationObserver(() => removeDuplicateCodeButtons(toolbar))
  .observe(toolbar, { childList: true, subtree: true, attributes: true, attributeFilter: ['title', 'data-original-title'] });
```

The left-side code button we built is excluded from this removal list. Deleting code is always safer when you also decide what you will not delete.

## The cost of coexistence

This approach leaves the legacy alone, at the price of more defensive code. Every behavior like dragging, resizing, the settings panel, or font-size change carries a condition checking "are we in some other state right now".

And if the existing feature changes the way it toggles state classes, our UI turns off. Then there is nothing to do but recompute and turn it back on. I'm leaving that as the limit of this approach.

Still, failure in this direction is small. Our UI not appearing for a moment is an inconvenience; someone else's feature breaking is an incident. When building on top of someone else's code, deciding which failure you will take was half the design.

The next post is the most visible part of this editor: building scroll-reveal effects without a library, the color, radius, and image settings panels, and code mode.
