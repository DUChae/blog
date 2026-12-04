---
title: "Why I saved mobile editing as media rules instead of iframe HTML"
description: "One responsive editor with a 320-768px preview instead of a second mobile editor, and why mobile edits are stored only as media rules in CSS."
translatedFrom: 2026-09-22
source: obsidian
---

This feature started from the question "do we have to build another editor just for mobile?" The existing editor was not responsive. The editing screen did not fold down to a narrow screen, and there was nowhere to store a different value per screen width. So the first plan was a separate mobile-only editor.

Instead I redesigned the one editor to be responsive. Desktop, mobile, and code are reached with a screen switch, and mobile mode is a 320–768px iframe preview. Fix a block, switch to mobile mode, and you see right away how the block you just fixed looks at that width. The site owner checks the mobile screen where they are editing, instead of opening a phone separately before publishing.

What remained was the storage format. After hiding elements, reordering them, and adjusting images in the mobile preview, where does that result go?

The easy way is to save the whole HTML inside the iframe. But then the same content exists twice, and the PC screen and the mobile screen point at different posts. When the site owner edits on PC, the mobile side keeps the old content.

So I **saved the editing result only as CSS rules gated on screen width**. The content stays in one copy; only the way it shows differs by screen width.

> **Summary**
> Background: the legacy editor was not responsive, so a separate mobile editor was the plan. Instead I designed one editor to be responsive and previewed it at 320–768px.
> Problem: saving mobile edits as iframe HTML duplicates the content and overrides the site's existing CSS.
> Decision: store PC values as `min-width: 769px` rules and mobile values only as `@media (max-width: 768px)` rules inside the body.
> Result: one copy of the content, and editing rules that can be reverted per property. The cost is that edits CSS cannot express are restricted.

## Preview in an iframe, save as CSS

Mobile mode adjusts the width in a 320–768px iframe with presets, a number input, and handles on both sides. The default is 375px. The iframe is there so the site's media queries respond to the actual width. Shrink only the screen while the CSS still uses PC values, and the preview differs from what the user sees on a real phone.

The preview renders the body being edited as it is. When you change the width you see, on the same screen, where a value you just set breaks. Had I built a separate mobile editor, those two screens would have been separate documents, and content fixed on one side would have to be matched again on the other.

The editing result is split across two places.

| Screen | Where it is stored | Applied under |
| --- | --- | --- |
| Desktop | Base rules in the body styles | `min-width: 769px` |
| Mobile | A separate `<style>` element inside the body | `@media (max-width: 768px)` |

The two values never mix in the same rule, so changing spacing on PC does not change the mobile value. The site's own CSS is untouched. The rules we generate apply only to selectors we generated.

### Conditions that make the preview like a real phone

Dropping the editing area into an iframe as is does not apply the site CSS. So the preview creates a new document (`document.implementation.createHTMLDocument`). It puts a `<base>` and a viewport meta into that document and copies the current page's `<style>` and `<link rel="stylesheet">`. Styles used only as preview markers are left out.

Site CSS often uses ancestor selectors like `.section .content`. Move only the body and those rules no longer apply. So I wrap the editing area's ancestor shell in the copy and leave out the toolbar and the other blocks. The body's `class` and `id` move as is, so class rules the site attached come back to life.

The width keeps its real value even when the screen is narrow. If the preview canvas is narrow, `transform: scale()` shrinks only the display, and the iframe width stays at 320–768px. That way the inner media queries see the width I set, not the shrunken screen.

### Making a fixed block appear in the preview immediately

Mobile mode's width changes in three ways: presets (320, 360, 375, 390, 430, 768px), a number input (clamped to 320–768px), and the handles on both sides (arrow keys 1px, Shift 10px, Home and End).

Getting editing changes across to the preview is one event. When the editor signals a change, I wait 80ms and redraw the preview. During the redraw I remember the scroll position and the selected element and restore them. Fix a block and switch to mobile mode, or apply a value in mobile mode, and the result appears on the same screen right away.

The saved shape looks like this. Each element gets a key, and the rule for that key carries only the properties that changed.

```css
/* PC value: base rules in the body styles */
[data-ve-el="k7f3a"] { padding: 32px 24px; }

/* Mobile value: one per element, a <style data-ve-mobile="k7f3a"> inside the body */
@media (max-width: 768px) {
  [data-ve-el="k7f3a"][data-ve-el="k7f3a"] { padding: 16px; }
}
```

Writing the selector twice is not a mistake. Because the rule lands on the same element as the site's existing rules, I repeated the same attribute to raise specificity without adding a new `!important`. With only one element selected on screen, you can predict which side wins, the site's rule or ours.

Sometimes the PC value is already pinned with an inline `!important`. In that case I do not delete the PC value. Instead I wrap the inline value in a variable (`var(--ve-m-k7f3a-padding, 32px 24px)`) and change only that variable in the mobile block. At PC width the variable is not set, so the original value applies; at mobile width, the new value applies.

```javascript
function applyMobile(el, changes) {
  const key = keyFor(el);                 // If there is none, attach a new key to data-ve-el
  const decl = readMobile(el, key);       // Object holding only this element's mobile declarations

  for (const [prop, value] of Object.entries(changes)) {
    if (value === null) {                 // Reverting a property clears both the property and the variable
      decl.removeProperty(prop);
      decl.removeProperty(`--ve-m-${key}-${prop}`);
      continue;
    }
    if (el.style.getPropertyPriority(prop) === 'important') {
      const pc = el.style.getPropertyValue(prop);
      el.style.setProperty(prop, `var(--ve-m-${key}-${prop}, ${pc})`, 'important');
    }
    decl.setProperty(`--ve-m-${key}-${prop}`, value, 'important');
    decl.setProperty(prop, value, 'important');
  }
  writeMobileStyle(el, key, decl);        // <style data-ve-mobile="key">
}
```

The reason rules do not pile up when the same element is edited many times is that I rewrite that element's declaration object instead of appending strings. Reverting works per property too. The screen marks which properties changed on mobile and gives each of them a button to clear it.

This `<style>` element has to stay in the saved copy for the edits to apply. It is an exception to the "delete what we made" rule from the previous post, so I put this element and the element identifier attribute explicitly on the keep list. What gets deleted is only the handles, the preview classes, and generated CSS whose references are gone.

## What I made editable

These are the things mobile mode can do.

- Hide a visible element, and make a hidden element visible again
- Reorder within the same parent
- Change how an image fits (keep the ratio, fill, focal point)
- Grow and shrink text size by 1px
- Mark changed properties and revert them individually

Continuous clicks on text size are grouped into one undo step. Press it several times within a second and the size keeps changing, but a single undo returns it to the original size. In a feature that works in 1px steps, one undo step per click would force the user to press undo dozens of times.

Individual revert is based on a change record. That record is also what lets the screen mark "changed on mobile". The unit of revert is the property, not the element. Revert the spacing you changed and a hide you set along with it stays.

```javascript
function isChanged(el, property) {
  const key = el.getAttribute('data-ve-el');
  if (!key) return false;
  const decl = readMobile(el, key);
  return decl.getPropertyValue(property) !== '' ||
         decl.getPropertyValue(`--ve-m-${key}-${property}`) !== '';
}

function revert(el, property) {
  applyMobile(el, { [property]: null });   // Clear only that property
}
```

## Edits that cannot be expressed were restricted

Reordering is expressed with CSS `order` and the flex direction. That only works between siblings inside the same parent. So these cases are restricted.

| Structure | Why it is restricted |
| --- | --- |
| Tables (`tr`, `td`) | `order` does not apply, and swapping rows and columns breaks the meaning of the table |
| Mixed text and elements | Elements sitting among text have no notion of order |
| Absolutely positioned elements | The position is fixed by coordinates, so order is irrelevant |
| Moving to another parent | Media rules alone cannot move the DOM |

Restrictions are blocked in code first, and the screen shows the reason.

```javascript
function canReorder(el) {
  const parent = el.parentElement;
  if (parent.closest('table, tr, td')) return 'NO_TABLE';
  if (getComputedStyle(el).position === 'absolute' || getComputedStyle(el).position === 'fixed') return 'NO_ABSOLUTE';
  if (getComputedStyle(parent).display === 'inline') return 'NO_INLINE_PARENT';
  return 'OK';
}
```

Restricting does not mean the feature is missing; it means showing why it does not work when pressed. If a user tries and nothing happens, they assume the feature is broken. So those entries are shown disabled with a short reason.

## Tradeoffs

The media-rule approach keeps the content in one copy and does not collide with the existing CSS, at the cost of a narrower range of expressible edits. Edits that change structure (moving to another parent, rebuilding a table) cannot be handled at all.

Not building a separate mobile editor has its cost too. Split the two editors and each owns only its own screen, but features and fixes have to be maintained twice and the storage format becomes two things. Merge them and features stay single, but the storage format has to be defined in terms of screen width and the expressive range has to be restricted. The rules in this post are how I pay that cost.

What still makes the choice right is that failure is small. An edit CSS cannot express ends as "not possible", while storing content twice makes failures pile up quietly. It is the kind of thing where the site owner edits a post on PC and discovers much later that the mobile screen still shows the old content.

Scripts on the site do not run in the preview. I opened the iframe with `sandbox="allow-same-origin"` to block script execution. That removes the risk of a script mixed into the saved copy running in the preview, but it also means elements that need a press, like tabs and sliders, cannot be tested in the preview. Those have to be checked on a real device.

The next post is about images and drafts. It starts with the story of putting images in as Base64 and making both the HTML and the database heavy.
