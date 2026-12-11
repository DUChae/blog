---
title: "Why my generated blocks all looked alike when every run got different settings"
description: "The server picked a random color and layout for each block and put them in the prompt, yet the results kept coming out as an ivory background with a heading and a row of cards. The choices…"
translatedFrom: 2026-12-10
source: obsidian
---

When I opened the block library, the blocks looked too much alike. The server was picking a random hue, theme and layout for each block and putting them in the prompt, but the screen kept showing an ivory background, a heading, and a row of rounded cards below it.

> **Summary**
> Problem: the generation settings differed every time, but the results converged on similar background colors and the same structure.
> Cause: the color was "near this hue, adjust if it clashes," so the model lowered the saturation, and there was no setting for the background style at all.
> Result: after the server started passing computed color values, all 17 remaining blocks made since then use the requested background color in their code.

## Different settings, same result

As I covered in part 20, the server builds blocks every night. It randomly picks a category (a section type such as hero, pricing or FAQ), a mood, a hue (0 to 360 degrees), a theme and a layout, builds a prompt, and the model writes HTML from that prompt.

First I put the stored generation settings of each block next to its actual CSS background color.

| Block | Requested hue | Requested theme | Actual background |
|---|---|---|---|
| A (call to action) | 84° (lime) | two-tone split | `#181b17` nearly black |
| B (services) | 52° (yellow) | softly tinted background | `#f8f7e9` ivory |
| C (testimonials) | 22° (orange) | gradient between two close hues | `#f9f2ed` → `#f4eded` ivory |

The requested hue only showed up a little in accent colors such as buttons. The background was a near-white ivory for light themes and a near-black for dark ones.

I also checked the structure. I rendered six blocks at 1280px wide, and all of them had the same shape: a plain background, a heading at the top, and a group of cards below. Even the block that was given a "centered minimal" layout ended up as three cards.

## Choices left to the model drifted to the safe side

The cause was in the prompt. For color, it gave a direction, not exact values.

```text
Colors: pick a palette that fits the mood, built around a base hue near 84 degrees
(adjust it if that hue clashes with the mood).
```

With room to "adjust if it clashes," the model picked a low-saturation background that would not clash with any mood. The requested hue survived only as an accent color.

The structure was a more basic problem. The settings the server picked had **nothing about how to build the background**. All ten themes were "a background in some color," and only one of the twelve layouts put a photo in the background. On top of that, the layout was followed by "adapt it to fit the section," which left the model room to drop the requested layout and fall back to the familiar heading and cards.

I also suspected the editor might be overriding block colors through color variables, but no code in the frontend or backend defined those variables.

## The server sets the values, the model follows them

The fix has one direction. I reduced the room for the model to judge, and let the variety come from the server's random picks.

For color, the server computes four actual hex values from the hue and the theme (light, dark, or colored background) and passes them in. I kept the background saturation between 0.2 and 0.45 so the blocks don't stand out wherever they are used.

```diff
- Colors: pick a palette ... near {hue} degrees (adjust it if that hue clashes).
+ Colors: use exactly this palette: background {surface}, alternate background
+ {surface_alt}, accent {accent}, text {text}. Add no other hues.
+ Background: {background}. Heading placement: {heading}.
+ Follow the layout, background and heading placement exactly.
```

This is a simplified prompt. I added two new settings for the server to pick: six background styles (plain, two bands, gradient, full photo background, photo and color split, photo strip) and four heading positions. I removed one layout that overlapped with the background styles.

After this change, two more problems surfaced.

First, a block for the manufacturing and factory topic came out pink. Its hue was 336° and its mood was "soft pastel tones." Now that the server set exact color values, the problem of picking the hue from the full 0 to 360 range became visible as it was. I defined suitable hue families for each topic and made the server pick one of them, varying only within ±12°. I also replaced the two moods that named colors directly ("pastel tones," "dark mood") with wording that has no color in it.

```diff
- "hue": rng.randrange(360),
+ "hue": (rng.choice(TOPIC_HUES[topic]) + rng.randint(-12, 12)) % 360,
```

Second, no hero block had ever been made. Of the 14 blocks left, there were zero hero, about and pricing blocks. When I ran the selection code 10,000 times, hero came up 1,062 times, so the code was picking evenly. With 12 categories and 21 draws, the chance that a given category never appears is about 16%, so it was chance from a small sample. Still, pure randomness could skew again, so I changed it to count blocks per category right before generating and pick among the categories with the fewest.

```diff
- category = rng.choice(CATEGORIES)
+ fewest = min(counts.get(c, 0) for c in CATEGORIES)
+ category = rng.choice([c for c in CATEGORIES if counts.get(c, 0) == fewest])
```

Deleted blocks drop out of the count, so a category I delete because I don't like it gets filled again. In exchange, the category is no longer random; it is closer to a rotation.

## The requested background color came through as given

After the fix, I checked the blocks the production server made and still keeps, straight from their stored code. I recomputed each block's palette from its hue and theme, and looked for those hex values in the block code.

| Period | Blocks | Requested background color in code | All four colors present |
|---|---|---|---|
| After passing color values | 17 | 17 | 11 |

Blocks made before the color values were passed have no requested hex values, so they can't be compared the same way. Instead, as the first table shows, they clustered around ivory and black.

The categories also evened out. The nine blocks made after the category change were 2 hero, 2 about, 2 pricing, and 1 each of contact, FAQ and features. The first three were hero, pricing and about, which had zero blocks until then. The background styles were also spread across the nine: 2 full photo backgrounds, 2 photo splits, 2 two-band backgrounds, 2 gradients and 1 photo strip.

That said, this result comes from checking whether the color values are in the code and what the generation settings were. I did not render the blocks made after the fix to compare whether the structure on screen actually became more varied. I also did not check how the six blocks missing some of the four colors look on screen.
