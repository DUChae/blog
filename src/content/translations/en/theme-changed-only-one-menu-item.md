---
title: "I picked a theme and only one menu label changed"
description: "The color tokens were wired up and the tests passed, but switching themes left the site looking the same. Every large surface used tokens that were close to white or black. I fixed it by de…"
translatedFrom: 2026-12-17
source: obsidian
---

I added a theme picker to the editor. You click a swatch and the colors of the whole site follow. The tests all passed, but when I actually used it, the colors only showed up here and there.

> **Summary**
> Problem: After switching themes, the only visible change on the first screen was the color of the current menu label.
> Cause: Large surfaces such as the header, footer and sections only use the background and text tokens, and in every theme those two were close to white and black.
> Fix: I derived four color schemes from the five tokens and let the header, footer and each section pick one. Text contrast is above 4.5:1 for all 6 presets and 4 schemes.

## The tests passed and the screen stayed the same

The first version of a theme was a set of five colors: primary, text, muted text, surface and background. Clicking a swatch outputs those five values as CSS variables. The gray lines and surfaces hardcoded in the base CSS were also changed to read the variables.

The tests looked at variable values. They checked that clicking "Forest" set the primary color variable of the page body to the forest color, and that undo brought it back. They passed. The variables really were changing.

The screen, though, was almost unchanged. With an orange theme selected and the before and after captures side by side, the only difference that stood out was the color of the menu label for the current page.

## Every large surface was white or black

The wiring was fine. The problem was where each color was used. This table shows which token each place used.

| Place | Token it used | When the theme changes |
| --- | --- | --- |
| Header, section background | background | `#ffffff` in 8 of 9 themes, `#fffcf8` in one |
| Footer background | background with 2% text color | almost white |
| Headings, body, menu | text | all close to black |
| Current menu item, buttons | primary | clearly changes |

The color that changes noticeably is the primary color, and it only appeared in small places such as the menu highlight and buttons. The first screen of the sample page had no button either. That left one menu label.

The more readable you make a palette, the whiter the background and the blacker the text. Adding more presets would not have solved it.

## Letting each section pick a color scheme

There were three ways to fix it.

| Option | Upside | Catch |
| --- | --- | --- |
| Use the primary color more widely | Storage format stays the same | Sections cannot differ from each other |
| Add color fields such as header background and footer background | Easy to understand | Customers now pick 8 colors |
| Derive 4 color schemes from the 5 colors | Still only 5 colors to pick | Each section needs a scheme assigned |

I picked the third. It is similar to what Squarespace does. The four schemes are light, soft, strong and darkest, and "strong" uses the primary color as its background.

Inside a scheme, the token variables themselves are redefined. The headings, buttons and cards inside read the new colors without being changed.

```mermaid
flowchart LR
  A[5 theme colors] --> B[Compute 4 color schemes]
  B --> C[Redefine variables per section]
  C --> D[Headings, text and buttons read the same variables]
```

### Swapping CSS variables makes them invalid

"Darkest" uses the text color as its background and the background color as its text. Written directly in CSS it looks like this, and this code does not work.

```css
[data-scheme="dark"] {
  --text: var(--background);
  --background: var(--text);
}
```

The two variables point at each other on the same element, which makes a cycle. CSS treats every variable in a cycle as invalid. So the values are computed in JS at render time and written out as hex. This is simplified from the real code.

```ts
function schemeColors(t: Theme) {
  const on = readableOn(t.primary); // white or dark navy, whichever has more contrast
  return {
    light:   { background: t.background, text: t.text },
    soft:    { background: t.surface,    text: t.text },
    primary: { background: t.primary,    text: on, muted: mix(on, t.primary, 88) },
    dark:    { background: t.text,       text: t.background, primary: t.accent },
  };
}
```

The rule that paints the background and text color is wrapped in `:where([data-scheme])`. `:where` has zero specificity, so a section background the customer picked directly always wins.

### 80% left the muted text too faint

Muted text on a strong background is a mix of white and the primary color. The first ratios were 80% for text and 12% for card surfaces. A test that computes contrast for every preset and every scheme caught it here.

| Mix ratio (muted text, surface) | Contrast of muted text on surface |
| --- | --- |
| 80%, 12% | Below 4.5 in 5 of 6 presets (as low as 3.75) |
| 88%, 8% | Lowest value is 4.68 |

The bar is WCAG AA for normal text, 4.5:1. Instead of adding exceptions to the test, the ratios were changed. The default footer text color also dropped to 4.30 for one preset in the same test, so it now uses the muted text token.

## Now the footer and sections change together

The top half is before the fix and the bottom half is after. Both show the test sample page with a reddish theme selected. The presets were redone in between, so the colors are not exactly the same.

<img src="/images/vault/page-editor-theme-before-after-691f9a76.png" alt="page-editor-theme-before-after" loading="lazy" />

Clicking a swatch also assigns a scheme to the footer. The two middle sections were set to "soft" and "strong" in advance on the sample page. Text on a dark background turns light on its own.

That was exactly the remaining problem. A section with no scheme is still white. Alternating colors by order in CSS would be easy, but moving one section would shift every color after it, so I did not use it.

Instead, there is now a button that starts an empty page with three sections that already have schemes, and another that fills in schemes on an existing page in one go. It skips sections that contain directly picked colors, because a directly picked text color might become unreadable on a dark background.

There are things I gave up. Colors the customer picked directly and code blocks made by the generator do not follow the theme. Directly picked colors now carry a "not a theme color" note and a button to revert them. I only checked this in Linux Chromium, and the feature is not in production yet.

I left the implementation to AI coding agents, while I tried the screen and chose the direction. The lesson that stayed with me is that the tests and I were looking at different things. The tests checked whether the variables changed, and I checked whether the site changed. The tests now check the actual background colors of the footer and sections too.
