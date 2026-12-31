---
title: "The text vanished from an AI-made first screen because the color names had flipped"
description: "In a page designed by AI, the heading and button in the first section became the same color as their background. The cause was that color names change meaning in dark sections, and I fixed…"
translatedFrom: 2026-12-31
source: obsidian
---

I made one page to see whether the AI used the new parts from [the previous post](/blog/scenes-change-the-layout/) well. The tabs and steps were in as requested, but the text box on the first screen was empty.

> **Summary**
> Problem: In the first section the AI made, the heading, description and button were the same color as the background, so nobody could see them.
> Cause: Color names flip their meaning in a dark section, but the AI had written them as if the section were light.
> Fix: The code that tidies the AI's answer now removes color names that would be invisible, and I added unit tests.

I left finding the cause and fixing it to an AI coding agent.

## The text box is there but the text is not

In the picture below, the top is before the fix and the bottom is after. The request was one sentence that began by asking to turn the whole page into a warm cafe mood.

<img src="/images/vault/dark-section-text-dbbf355d.png" alt="dark-section-text" loading="lazy" />

The text had not been deleted. The computed colors in the browser showed that both the letters and the text box were `rgb(103, 50, 37)`. The photo behind was meant to be darkened, but it was covered in white instead.

## The same name is a different color in a dark section

Our documents store colors as names instead of values. `background` is the background color and `text` is the text color. When a section becomes a dark section, the names stay and the colors they point to change.

| Name | Light section | Dark section |
| --- | --- | --- |
| `background` | Light color | Dark color |
| `text` | Dark color | Light color |

This is convenient when a customer changes the section color. The text inside becomes a readable color without anyone fixing each piece.

The AI's answer did not match this rule. This is a simplified shape.

```json
{
  "scheme": "dark",
  "backgroundOverlay": "text",
  "heading": { "color": "background" }
}
```

Read as a light page, the answer makes sense. It means covering the photo with the dark text color and writing the heading on top in the light background color. But the section was `dark`, so both names flipped.

```mermaid
flowchart LR
  A[Heading color: background] --> B{Section}
  B -->|Light section| C[Light letters]
  B -->|Dark section| D[Dark letters]
  D --> E[Same color as the dark text box]
```

Our own code could play a part too. There was already a rule that turns a section `dark` when a photo on a light site is covered with a dark color, so that the text stays readable. Even if the AI had not written `dark`, the result would have been the same.

## Tidying the answer instead of explaining it to the AI

I could have added a line to the rules we give the AI. But writing a rule does not mean the AI always follows it. Code can clearly tell whether two colors are the same, so I fixed it where the AI's answer is tidied.

At first the plan was to remove the color only when the section was `dark`. On a second look, the same thing could happen in a section filled with the brand color. When I added that case to the tests, the test failed. On a dark site, a rule that turns strong sections back into normal ones runs first, so the condition on the section type did not match.

So I changed it to look at whether the section has its own background instead of what type it is. In a section without its own background, text in the background color is invisible whatever the type. This is simplified code.

```diff
-const swapped = section.scheme === "dark" && !isDark(site.background);
-if (swapped && part.color === "background") delete part.color;
+const bare = !section.background || section.background === "background";
+if (bare && !part.background && part.color === "background") delete part.color;
```

It only removes the color and does not replace it with another value. Without a color, the text follows the section's text color, which is already set to suit the section. Parts that have their own background, such as buttons, are left alone.

The color that covers the photo could not be removed, so I changed its name. When a strong section asks to be covered with `text`, it is covered with `background`.

## Result and what is left

I kept two cases as unit tests: text over a dark photo on a light site, and text in a brand-color section on a dark site. Both pass. The bottom half of the picture above is the saved AI answer drawn again with the same fix applied.

I have not made a new page with the real AI since the fix. This code also only catches the exact name of the background color. It does not catch every case where the name is different but the colors are close enough to look faint.
