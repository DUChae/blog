---
title: "To style sections without turning them into code blocks, I opened a CSS field for staff only"
description: "Adding one more effect to a section meant converting the whole section into an HTML code block. I added more entrance effects, a staff-only CSS field that applies only inside its section, s…"
translatedFrom: 2026-12-21
source: obsidian
---

I was asked how to add effects and styling to a section freely. In the current editor there was only one way. You convert the whole section into an HTML code block. Then you can add any effect you want, but the customer can no longer edit that section's text and photos component by component.

> **Summary**
> Problem: Styling freedom for a section and the customer's ability to edit its text and photos directly were an either-or choice.
> Fix: I added more effects, opened a CSS field that applies only inside its section and section JSON editing to headquarters staff only, and made the server accept from customers only CSS that already existed.
> Result: Checked with unit tests and browser tests, and the shapes of CSS that escape a section are kept as a test list. It is not on the production server yet.

## There were two places where people got stuck

The first is the section styling above. As I said in part 5, style values are not CSS strings; only fixed values are accepted. That makes it hard for customers to break the page, but if the effect you wanted was not on the list, a code block was the only way.

The second was width. You could pick a max body width per section, but the header and footer were fixed at 1232px with no setting to change them. Widen only the body and the logo and menu no longer line up with it.

## What I built

### More entrance effects (everyone)

First I solved as much as I could without opening CSS. I added entrance effects from the left, from the right, zoom, and one by one. One by one shows columns and list items 0.12 seconds apart. A separate hover option lifts cards and photos when the mouse is over them.

Effects do not play in the editor; they run only on the public page. For people with reduced motion turned on, or with scripts off, everything is visible from the start. Lift only applies on screens with a mouse.

### A CSS field that applies only inside its section (staff only)

A list cannot cover everything, so I opened a per-section CSS field to headquarters staff only. Writing `h2 { ... }` applies only to the h2 inside this section. The section itself is styled with `& { ... }`.

The containment is CSS nesting. The whole CSS the staff member wrote is wrapped in one section selector. Below is a simplified version of the real code (names are made up).

```ts
// Simplified code
function scopeSectionCSS(selector: string, css: string) {
  if (!css.trim() || sectionCSSError(css)) return "";
  // @keyframes cannot sit inside another rule, so pull it out
  const { frames, rest } = pullOutKeyframes(css);
  return `${frames}${selector}{${rest}}`;
}
// scopeSectionCSS('[data-block-id="S1"]', "h2 { color: red }")
// → '[data-block-id="S1"]{h2 { color: red }}'
```

Wrapping looked like the whole job, but there were quite a few shapes that escape the wrapper. The table lists only the typical ones from the test list.

| CSS written | Why it is dangerous | How it is blocked |
| --- | --- | --- |
| `} body{display:none} [x]{` | Closes the wrapping brace first and changes the whole page | Brace pairing check |
| `:not(&){display:none}` | `&` inside parentheses selects everything that is not this section | Reject `&` inside parentheses |
| `url(https://...)`, `image-set(...)` | Loads an outside address | `url()` only with an in-site path starting with `/` |
| `@import`, `@font-face` | Outside files or page-wide rules | Only `@media` `@supports` `@container` `@starting-style` `@keyframes` |
| `</style><script>` | Closes the style tag and escapes | Reject `<` |
| `h2{background:url(/a/*)}body{...}/**/)}` | Comments and addresses interleave, so the browser and the check close braces in different places | Mask comments, strings and addresses as one chunk before checking |

The last row was the trickiest. The check replaces comments, quoted strings and in-site addresses with blanks of the same length, then counts brackets. Where the browser reads one chunk, the check has to read one chunk too, so braces close in the same place.

The save check, the server, the editor canvas and the public HTML all use this one function. If one of them were looser, that is where CSS would leak.

The CSS is stored in a separate field of the section, not in the style values (`style`). In the style values, pressing the "reset all" button would also wipe the staff member's CSS.

### Customers can only re-save CSS that already existed

The customer screen has no CSS field. Hiding it on screen is not enough, so the server save check rejects new CSS from anyone who is not staff.

```diff
 // Simplified code
+const prevCSS = new Set(prevPage?.sections.map(s => s.props.css));
 sections.forEach((section, i) => {
+  if (!staff && section.props.css && !prevCSS.has(section.props.css)) {
+    errors.push({ path: `sections.${i}.props.css`, message: "직원만 섹션 CSS를 추가하거나 바꿀 수 있습니다." });
+  }
 });
```

The rule is "exactly the same CSS that was already on this page". So a customer can still duplicate a section within the same page, delete a section, or edit the text of that section. When a section with CSS is pasted into another page, the editor drops only the CSS, because otherwise the save would be rejected.

Editing by talking to the AI does not send the CSS either, and picking a draft from the AI keeps the original CSS. The JSON Schema given to the block generator does not have this field.

### Viewing and editing section JSON (staff only)

In the same place I added a button to view and edit the section JSON. Staff use it to change several values at once or to try combinations the panel does not offer.

<img src="/images/vault/page-editor-section-json-dialog-1b52f05c.png" alt="With a section selected, the headquarters-only field appears at the bottom of the right panel and the section JSON dialog is open" loading="lazy" />

The screen above is sample data from the test app. The "headquarters only" field at the bottom right only appears with staff permission.

Saving goes through the same check as JSON paste, and if something is wrong it tells you which field. Unknown fields are removed. The section id does not change, and if copied components cause duplicate ids, only the duplicates get new ones. One undo takes you back to before the edit.

### A site width that the header, body and footer follow together

I added "site width" to the design tab of site settings. You pick normal (1200), wide (1440), or a custom value (960 to 1920).

<img src="/images/vault/page-editor-site-width-setting-44ec0dd0.png" alt="The site width field at the bottom of the site settings design tab" loading="lazy" />

The value goes out as one variable in the site CSS, not in the page CSS.

```diff
 /* Simplified code */
+:root { --site-width: 1440px; }   /* only emitted when chosen */
 .site-header-inner {
-  max-width: 1232px;
+  max-width: calc(var(--site-width, 1200px) + 32px);
 }
 .section-rows {
-  max-width: 1200px;
+  max-width: var(--site-width, 1200px);
 }
```

The reason is to avoid republishing. If the width were baked into page CSS, every page would have to be republished each time the width changed. As a variable, only the site CSS has to go out again. Sections that set their own max body width stay as they are, and the "normal" option in that field was renamed to "site width".

## What I checked and what is left

For section CSS, the unit tests hold both the shapes that escape a section and normal CSS. The browser tests check that customers do not see the field, that wrong CSS is rejected, and that CSS on one section does not apply to the section next to it. The server tests check that a customer saving new CSS is rejected. For site width, I tested that the header, body and footer widen together in the editor and in the public HTML, and undo.

One test caught something during the run. There is a test that developer words like "JSON" must not appear in the AI dialog, and it caught the "section JSON" text in the staff field. The staff field is only visible to staff, so I excluded it from that test.

The first screen is 337.7KB, within the 340KB budget (local build). There is not much room left.

Some things remain. `@keyframes` is pulled out of the section, so its name is shared by the whole page. If two sections use the same name differently, they clash. Values that cover the whole screen, like `position: fixed`, are not blocked. This field is staff only.

If a customer deletes a section with CSS, saves, and then undoes, the server sees "CSS that was not there" and rejects the save. Code blocks have the same limit. Site width still picks image size candidates based on 1200px, and pages published before this feature have to be republished once to follow the width. Wiring the save check into the production server has been handed over to the server side.
