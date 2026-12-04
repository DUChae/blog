---
title: "A drag handle got saved into the body: rules for separating editing UI from content"
description: "Editing UI slipping into saved HTML shows users tags they never wrote. Fixing the handle, links, and icons on one rule, and scoping editor CSS so it cannot leak."
translatedFrom: 2026-09-22
source: obsidian
---

Layering an editing UI onto an editor means drawing that UI in the same DOM that holds the user's post. It looks fine on screen and quietly becomes a problem at the moment of saving. The next time the user opens the post, they see the tags we made instead of their own writing.

This post covers three problems, judged by the HTML that gets saved. All three had different causes, but one principle: **editing UI is not content, and it is removed only from the saved copy.**

At the end I widen the same boundary in the opposite direction. Once the problem of our UI leaking into the post is closed, what remains is our styles leaking out to pages outside the editor.

> **Summary**
> Principle: editing UI may live in the original DOM, but never in the copy made for saving.
> Incident 1 and 2: a drag handle was saved into the body, and linking a card broke the layout.
> Incident 3: replacing an icon removed tag-based CSS and centering collapsed.
> Incident 4: a class rule written for inside the editor also applied to builder screens outside it.
> Verification: 13 checks for save, re-edit, and repeated save, plus 14 overlay regression checks, all passed.

## Incident 1. The handle was saved into the post

I put the drag handle inside the target element as a child. On screen it looked like it floated above the element, but in fact it was inside it. When hiding it I only concealed it with CSS and did not remove it from the DOM, so the handle tag went straight into the body HTML on save.

From the user's side, a tag they didn't recognize appeared inside their paragraph, and editing again gave them two handles. It was hard to notice, so it went undiscovered for a while.

The fix took two steps. First, I put the handle directly under `body` from the start and updated only its screen coordinates. Not a child of the target, so it can never be saved.

```javascript
// Create the handles once at the top of the document and just follow coordinates
const handles = createHandles();
document.body.appendChild(handles.root);   // Outside the editing area

function follow(target) {
  const box = target.getBoundingClientRect();
  handles.root.style.transform =
    `translate3d(${box.left + box.width - 12}px, ${box.top - 12}px, 0)`;  // fixed positioning
}
```

The second is to make a copy on save and clean only inside that copy, instead of the original. We delete only what we made: editing UI elements, preview markers, and generated CSS nobody references. Tags and styles the user wrote are untouched.

```javascript
const MARKER = /^(ve-|data-ve-)/;          // Prefixes for the classes and attributes we make

function toSavableHtml(editor) {
  const copy = editor.cloneNode(true);       // Leave the original DOM alone
  copy.querySelectorAll('[data-ve-ui]').forEach((node) => node.remove());
  copy.querySelectorAll('*').forEach((node) => {
    [...node.attributes].forEach((attr) => {
      if (MARKER.test(attr.name) || MARKER.test(attr.value)) node.removeAttribute(attr.name);
    });
  });
  dropOrphanStyles(copy);                    // Remove only generated CSS with no references left
  return copy.innerHTML;
}
```

The copy is for undo. With the original DOM left alone, pressing save does not break the undo history. The save copy exists only for that moment and is thrown away.

This rule works only if we know everything we made. Miss one marker while adding a feature later and the same incident returns. So when removing a feature I also removed its buttons, events, dedicated functions, CSS, and checks together. Leftover code clouds the next person's judgment.

## Incident 2. Linking a card broke the layout

Selecting a whole card and applying a link made the cards stack vertically and lose their button look. Two causes overlapped.

- Whitespace between elements was wrapped in empty `<a>` tags, opening empty cells in flex and grid layouts.
- The new link merged with the existing `<a class="btn">` right beside it and overwrote its class and style.

The root cause was that the editor's default link handling treated the selection **by element**. Selecting only part of the text inside a card still targeted the whole card, and `range.nodes()` skipped the inner text when the selection was element-level.

So I built links by text node instead.

```javascript
function wrapSelectionText(range, href) {
  const walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
  const texts = [];
  while (walker.nextNode()) {
    if (range.intersectsNode(walker.currentNode)) texts.push(walker.currentNode);
  }
  return texts.map((node) => {
    if (!node.nodeValue.trim()) return null;        // Do not wrap whitespace
    if (node.parentElement.closest('a[href]')) {    // Already a link: change the address only
      node.parentElement.setAttribute('href', href);
      return node.parentElement;
    }
    const link = document.createElement('a');
    link.href = href;
    node.parentNode.replaceChild(link, node);
    link.appendChild(node);                          // Move the text as is
    return link;
  }).filter(Boolean);
}
```

I also settled the exceptions.

| Case | Handling |
| --- | --- |
| Text inside the selection | Wrap only text nodes with Range and TreeWalker (whitespace excluded) |
| A part that is already a link | Do not wrap again; change only the address |
| `<button>` | Wrap outside with a `display: contents` link so the button structure stays |
| Adjacent text | Do not split it; merge into a single link |
| Color of the new link | Keep the original text color with `color: inherit`, underline only on hover |

The last row was a design requirement. A link turning the text blue would look like the design the site owner set had broken.

## Incident 3. Changing only the icon un-centered everything

When replacing an icon, swapping the `<i>` element for a new SVG seems natural. But after the swap the centering collapsed.

The cause was that the site CSS gave styles by tag rather than by class. Rules like `.feature i { display: block; text-align: center }` apply only to the `<i>` tag. Replace the tag with an SVG and that rule is gone; strip the site class during the swap and both reasons for the centering disappear.

So I left the element in place and changed only what is inside it. If a glyph class is attached, I find it in the computed styles and remove only that class, then put an SVG sized 1em with `currentColor` inside.

```javascript
function swapIcon(el, svgText) {
  const glyph = [...el.classList].find(
    (name) => getComputedStyle(el, `::before`).content !== 'none' && /^(bi|fa|glyphicon)/.test(name)
  );
  if (glyph) el.classList.remove(glyph);     // Drop only the glyph class; keep the site's classes
  el.innerHTML = `<svg viewBox="0 0 16 16" width="1em" height="1em" fill="currentColor">${safeParts(svgText)}</svg>`;
}
```

Size and color inherit whatever the site set. The `<i>` tag stays too, so tag-based CSS keeps applying.

The SVG received is not inserted as is. `script`, `foreignObject`, `on*` event attributes, and `javascript:` values are rejected. The icon list is searched in a public icon set and converted to inline SVG.

## Incident 4. Our classes reached pages outside the editor

The editor does not open on a blank page. It sits on top of the website builder's working screen. The same document has a left menu, a top bar, other settings panels, and global CSS that differs per site. Our stylesheet loads into that whole document as well.

CSS applies wherever the selector matches. Rules like `.btn`, `.form-control`, and `input` that I wrote thinking of inside the editor also hit the builder's buttons and inputs outside it. In the other direction, the site's global rules reached inside our panels. The saved copy was clean while, during editing, the screens pushed each other's look around.

Prefixes alone were not enough. Even with a prefix on our classes, using someone else's class inside a selector leaks just the same. So I set the rules at the code level.

| Rule | Reason |
| --- | --- |
| Editor rules start from the one editor root | No other element in the same document enters the selector |
| Everything we make uses a prefix (`ve-`, `data-ve-`, `--ve-*`) | No name collisions, and one criterion when removing |
| Someone else's class and tag selectors are used only inside our root | Shared classes like Bootstrap are not overridden globally |
| Floating panels, modals, and notifications get our prefix classes too | UI attached to `body` follows the same rule |
| Dark mode turns on only through our attribute (`html[data-ve-theme="dark"]`) | Even if the site has a dark class, only our UI changes |

```css
:root {                     /* Define values only under our names */
  --ve-p600: #3182f6;
  --ve-border: #e5e8eb;
}

/* Start at the editor root and limit the toolbar to a direct child */
.note-editor.ve-editor > .note-toolbar { border-bottom: 1px solid var(--ve-border); }
.note-editor.ve-editor .ve-panel { border-radius: 12px; }

/* Shared classes inside modals are changed only inside our root */
.ve-modal .btn-default { background: var(--ve-g100); }

/* Do not write this. It changes every other button in the builder. */
.btn { border-radius: 12px; }
```

The editor root is Summernote's existing `.note-editor` with one of our classes added. If another editor on the same page was initialized a different way, our rules do not apply to it. Where the child structure is fixed, like the toolbar, I hold one level with `>` so the rule does not descend to similar elements in the body.

The visitor screen follows the same principle. Correction styles for fixing a site apply only on pages where our class is on `body`, and every selector starts under that class. Links we make are styled with one dedicated class (`a.ve-link`). The editor styles are not sent to visitors at all.

## I applied the same principle to links and images

After four incidents the rule came together into one.

| Target | What is saved | What is not saved |
| --- | --- | --- |
| Element layout | The order, spacing, and alignment the user set | Drag handles, overlays, tag labels |
| Links | The address and the text range wrapped | Selection marks, empty `<a>`, temporary classes |
| Icons | Inline SVG and inherited size and color | Editing glyph classes, the original `<i>` |
| Images | The uploaded URL | Crop previews, temporary data before compression |
| CSS | Editing rules that are referenced | Generated CSS nobody references, global selectors that reach outside the editor |

The first four rows of the table (layout, links, icons, images) moved into automated checks. I repeated save, re-edit, and save again to confirm no UI of ours stays in the body (13 checks). I separately confirmed the overlay does not collide with the existing block-editing state (14 checks).

The checks are pinned to strings and counts, like "zero classes starting with `ve-` in the saved copy" and "saving twice does not increase the handle count". Checking by eye only tells you the screen looks right; it does not tell you what is quietly leaking.

## What's left

The cleanup rule works only if it knows "what we made". So I gathered the prefixes in one place and made every new UI use them. The checks catch only the markers I expected, so an element built without a marker still gets out.

Scope has the same character. The saved-copy check only looks at whether our classes remain in the post. A style change on screens outside the editor leaves no trace in the saved copy. So this side is protected by rules for writing styles rather than by checks. One selector outside the root on a new panel can leak again.

The next post is about where to store PC and mobile editing values, that is, the storage format. It was the point where I almost repeated the same mistake in the form of iframe HTML.
