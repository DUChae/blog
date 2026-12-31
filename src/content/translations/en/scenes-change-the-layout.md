---
title: "89 effects and the pages still looked the same, so I changed layouts instead of decoration"
description: "However many effects I offered, every section kept the same structure. This is how I added 15 scenes that change the layout plus three new parts, which prompt rules made the AI choose diffe…"
translatedFrom: 2026-12-31
source: obsidian
---

In [part 28](/blog/effects-stored-by-name/) I grew the effect library to 89. When I used it, pages still felt monotonous. I asked the AI for a cafe, a law office, a kids' site and a hip brand, one each. The colors and fonts changed, but the section layouts were almost the same.

> **Summary**
> Problem: Decoration such as borders and patterns cannot change how a section is put together, no matter how much of it there is.
> Fix: I added 15 scenes that change the whole layout and scrolling, plus tabs, before/after and steps parts.
> Result: With one run for each of four requests, the number of sections with a scene went from 0 to 5 on each page.

I decided the direction and the scope. I left the research and the implementation to an AI coding agent.

## Well-made sites differed in layout, not decoration

We opened the first screen and the mid-scroll screens of Linear, Stripe, Family, basement.studio and Framer. Most of what stood out was a kind of thing our effect list did not have.

- Very large headings that fill the width of the screen
- Large rounded panels set in from the edges
- Sections where the heading stays and only the content moves past
- Photos scattered at an angle

None of these were about borders or shadows. They were about **what goes where**. So next to the eight effect slots I added one more slot that picks a layout.

## What gets stored is still one name

Scenes follow the approach from part 28. The document keeps only the name, and the CSS stays in our code. This is the shape with only the relevant parts left.

```diff
 {
   "type": "Section",
-  "style": { "cardLook": "tile", "effect": "stagger" }
+  "style": { "scene": "overlap", "cardLook": "tile", "effect": "stagger" }
 }
```

`overlap` places a text box over the edge of a large photo. It does not change the order of rows or parts, so removing the name brings the original layout back.

An effect that changes the layout only works with the right content. If you pick stacked cards for a section with no cards, there is nothing to show. So each scene checks for the content it needs with a CSS selector, and does nothing when it does not match. I chose to keep the original look rather than show the customer an error.

Movement such as pinning and stacking runs only on the public page. If sections moved along in the editor, they would be hard to select or drag. On phones, scenes that put text and photos side by side or overlap them go back to the original vertical stack.

## New parts that fit the content

Even with a new layout, rows of cards look alike. Tabs suit content with several branches, steps suit content with an order, and a comparison suits the same place before and after. I made these three into new parts.

Below is what the AI made when asked to split three services into tabs and show the consultation order as steps. Tabs are at the top and steps at the bottom.

<img src="/images/vault/story-parts-ai-77237daf.png" alt="A page with a services section that has three tabs, and below it the consultation order shown as steps 1 and 2" loading="lazy" />

The content has to be readable even when scripts do not run. Tabs show all their content one after another, and the comparison shows the two photos side by side.

The endless moving row I had put off in part 28 is in this time. It comes with a button that stops the movement, and people who turn on reduced motion get a row they scroll by hand.

## One line of the prompt changed a lot

Making scenes did not mean the AI used them well. I regenerated the same four requests each time the rules changed. The numbers are sections that have a scene, and each page has 7 or 8 sections.

| Rule | Cafe | Law | Kids | Hip |
| --- | --- | --- | --- | --- |
| Before scenes existed | 0 | 0 | 0 | 0 |
| Only the scene names and where to use them | 2 | 3 | 3 | 2 |
| Told to use scenes in four or more sections | 6 | 6 | 6 | 6 |
| Told to pick only from a combination for each mood | 5 | 5 | 5 | 5 |

The third row has the best numbers. But when I opened the pages, the half-width photo and the expanding photo were in all four sites. The monotony had only moved somewhere else.

So I wrote one line of matching scenes and effects for each of eight moods, such as trustworthy, warm and hip, and told the AI not to mix lines. After that, no scene appeared in all four sites.

In the picture below, the two pages on the left are the first result and the two on the right are the last. Each pair is the cafe mood and the law office mood.

<img src="/images/vault/scenes-before-after-0c2a1b7d.png" alt="scenes-before-after" loading="lazy" />

Something similar happened with strength. In the first result, 20 of 31 sections were marked "soft". I told the AI not to write a strength unless the customer mentions one, and the last result had none.

## What I gave up and what is left

I did not add 3D scenes or WebGL backgrounds. They make pages heavy and can stutter on phones. I also did not copy code from the example sites. I used only their look as a reference and wrote our own.

Some combinations had to be blocked. The effect that flips a card clashes with scenes that rebuild the inside of a card, so it does not turn on in those scenes.

The JS and CSS for the first screen are 361.8KB with gzip. I measured that on a local build, and our limit is 400KB.

The AI comparison is one run per request, so I cannot say it always comes out this way. I have not yet confirmed that the real AI picks the before/after photo or the card flip. And on one page the AI made, the text in the first section disappeared completely. That story is in [the next post](/blog/dark-section-hid-its-text/).
