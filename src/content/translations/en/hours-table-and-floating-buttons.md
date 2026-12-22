---
title: "From a cramped answer field to an opening-hours table and floating buttons"
description: "I folded the long item lists in the properties panel and made text fields grow with their content. Then I added an opening-hours table part and buttons that float on every page. For each fe…"
translatedFrom: 2026-12-22
source: obsidian
---

I got this feedback about the "answer" field in the FAQ part. It was hard to read, and the field scrolled on its own, so the panel showed more than two scrollbars at once.

> **Summary**
> Problem: parts with many repeated items made the panel long, and the answer field showed only a few lines and scrolled inside.
> What I built: folding items and text fields that grow with their content, plus two new parts, an opening-hours table and floating buttons on every page.
> Checks: the related E2E and unit tests pass, and the first-screen weight is 338.6KB, under the 340KB limit (build output, JS+CSS gzip -9).

## The panel was too long to find the item you wanted

The FAQ, feature list, and gallery parts each hold several items. Every item had its question, answer, link, and photo fields open, so editing the third item meant scrolling a long way down.

The answer field was a problem too. Its height was set with `rows`, so a long answer scrolled inside the field. The panel scroll, the field scroll, and the browser scroll all showed up on one screen.

## What I built

### Fold items and open only one at a time

The screen below is the panel after selecting the FAQ part. Each item shows only its first line, "number. question", and clicking it opens just that item.

<img src="/images/vault/page-editor-faq-fold-2b545583.png" alt="The FAQ panel with all three items folded, showing only the question titles and the up, down, and delete buttons" loading="lazy" />

I set three rules. The up, down, and delete buttons stay visible while an item is folded, so you don't have to open items just to reorder them. A newly added item opens right away. When you move an item up, its open state follows it.

```ts
// Simplified code
const [open, setOpen] = useState<number | null>(count === 1 ? 0 : null);
const moved = (from: number, to: number) =>
  setOpen(open === from ? to : open === to ? from : open);
```

The gallery shows a small photo (32px) and the photo description on the first line instead of text. If the description is empty, it says "no description".

Once folding was in, one E2E test caught a real problem. The "fix now" action in the pre-publish check moves focus to the photo description field, but it could not find the field inside a folded item. I changed it to open the matching item first and look for the field again on the next frame.

There is a cost. You can no longer open several items at once to compare them.

### Text fields grow with their content

I added `field-sizing: content` to multi-line text fields. The field grows as the text grows, and never gets smaller than 3 lines or larger than 16.

```css
.slot-textarea {
  field-sizing: content;
  min-block-size: calc(3lh + 2 * var(--field-space-y));
  max-block-size: calc(16lh + 2 * var(--field-space-y));
}
```

In browsers that don't know `field-sizing`, the field keeps a fixed height and scrolls inside as before. That is still usable, so I did not add a script that measures height. Scrollbars in the panel and dialogs now use `scrollbar-width: thin` and a light grey.

### Opening-hours table

I added opening hours to the "contact and tools" group in the parts list. This is how it looks on the public page. I took the screenshot on a Tuesday, so the Tuesday row is highlighted.

<img src="/images/vault/page-editor-hours-floating-public-f25c22f2.png" alt="A public page with a table of hours from Monday to Sunday, a closed day, a break time row and a note, plus two round buttons in the bottom right corner" loading="lazy" />

I kept the saved format narrow on purpose. There are always exactly 7 days from Monday to Sunday, times are 24-hour `HH:MM`, the break is one row, and the note is at most 80 characters.

```ts
// Simplified code
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const hoursProps = z.object({
  days: z.array(z.object({ open: clock, close: clock, closed: z.boolean() })).length(7),
  rest: z.object({ start: clock, end: clock }).optional(),
  note: z.string().max(80),
  today: z.boolean(),
});
```

The "today" highlight uses the visitor's device, not the server. The public page is pre-rendered HTML, so the day at render time can differ from the day of the visit. Each row carries its `getDay()` number (Sunday is 0), and a small script ships only when a table has the highlight turned on. The highlight does not rely on color alone; it uses a background, bold text, and the word "today" together.

I blocked the AI assistant from changing this part's values, the same as the map and contact form. Opening hours are facts the AI must not make up.

What I gave up is date-specific exceptions. Holidays and temporary closures go into the one-line note. There is also no per-day break time.

### Buttons that float on every page

Pick them in the basic tab of site settings and they float in the bottom right corner of every page. The types are call, KakaoTalk channel, contact, and back to top.

<img src="/images/vault/page-editor-floating-settings-52ffaa0e.png" alt="The floating buttons group in site settings with KakaoTalk channel and contact selected and a channel address entered" loading="lazy" />

For each type I first decided what happens when it can't be used.

| Button | What it does | When it can't be used |
| --- | --- | --- |
| Call | `tel:` with the phone number from the business info | Not drawn if there is no number |
| KakaoTalk channel | Opens the channel address in a new tab | Not saved if it isn't a channel address, with an error under the field |
| Contact | Goes to the first field of the contact form on that page | Hidden if there is no form and no target |
| Back to top | Scrolls to the top | Hidden on the first screen |

The back-to-top button uses `IntersectionObserver` instead of scroll events. A transparent marker as tall as the screen sits at the top of the page, and the button shows once that marker leaves the screen.

Testing the contact button turned up a bug. I had it focus the form's first `input`, and focus went to a field hidden to catch spam. That field has `tabindex="-1"`, so I excluded it from the search.

```diff
- form.querySelector("input:not([type=hidden]),textarea")
+ form.querySelector("input:not([type=hidden],[tabindex='-1']),select,textarea")
```

What I gave up is ordering and the editor view. The buttons stack in a fixed order, and they are not drawn on the editing canvas. They only appear in the full preview and on the public page.

## What I checked and what is left

The new E2E tests cover three scenes. Whether the closed day and note edited in the hours panel show up on the canvas and in the public HTML, whether exactly one row is highlighted as today, and whether a wrong KakaoTalk address is rejected. They also check that clicking contact on a page with a contact form moves focus to the name field.

The public HTML preview frame grows to the height of its content, so buttons fixed to the screen can't be checked properly inside it. The tests open the same HTML in a new tab instead. A hash-comparison test also guards that sites without floating buttons produce the same HTML and CSS as before.

The first-screen weight went over the limit once. Just exporting the new components from the shared entry file pushed it to 340.3KB. Building the CSS strings called functions at the top of the module, so the bundler could not treat that code as unused and drop it. Moving the two components to their own paths brought it to 338.6KB. Part 10 covers how an entry file can hold onto the first screen in more detail.

I did not check button placement or calling on a real phone. These features need a new render service build before they appear on public pages, and I handed that to the server side.
