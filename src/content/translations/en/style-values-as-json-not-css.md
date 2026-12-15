---
title: "I decided not to accept CSS for styling values, then measured how many px off the result was"
description: "Instead of putting whole HTML inside the page JSON, I store only a fixed set of styling values. A designed block rebuilt with that format differed from the original by 12.84px horizontally…"
translatedFrom: 2026-12-15
source: obsidian
---

I had changed the storage format to JSON, but some blocks in it still held a whole piece of HTML. I began to question whether putting HTML as it is inside JSON was a good form. This was an editor I was building to get away from HTML.

> **Summary**
> Problem: designed blocks could not be expressed with components, so they were stored as whole HTML.
> Decision: do not accept CSS, and store only a fixed set of styling values as JSON.
> Result: a block rebuilt with components only differed from the original by 12.84px horizontally at 1280px and within 0.02px at 375px.

## There was a reason the HTML had to be stored

There is a separate generator that makes blocks with AI, and its output is HTML. The editor put this HTML in a code block and let people edit only the text and photos.

Moving it to components would have been better, but that was not possible then. Headings had a fixed size per level and no color choice. Photo corners were fixed at 12px and column gaps at 24px. Even if the generator had produced component JSON, only plain pages would have come out.

I made the editor the reference point. The generator can be changed at any time, so the generator follows the editor's format. For that, the components had to become more expressive first.

## There were three options

| | Whole HTML | Accept CSS strings | Accept fixed values only |
| --- | --- | --- | --- |
| Range of expression | Anything | Almost anything | Only the items I build |
| Checks on save | Hard | Hard | Possible for each item |
| Editing panel | Needs separate parsing | Needs separate parsing | Values map directly to inputs |
| Adding items | Not needed | Not needed | Has to be done one by one |

The middle option gains expressiveness quickly. But any CSS can then enter the saved data, and it is hard to block values that affect other parts of the screen.

## I accept only fixed values, and added only what was needed

I chose the third. Colors can only be hex or the name of a shared site color, and sizes can only be numbers with an upper limit. Below is a simplified example.

```json
{
  "type": "Heading",
  "props": {
    "level": 2,
    "content": "<p>함께하는 매일이<br>더 편안하도록</p>",
    "style": {
      "base": { "fontSize": 48, "letterSpacing": -0.055, "color": "#2e281f" },
      "mobile": { "fontSize": 30 }
    }
  }
}
```

`mobile` holds only the values that differ from PC. Writing `token:primary` in `color` makes it follow the site's main color. Site colors are not stored in the page. They are passed in by whatever hosts the editor.

Text formatting still remains as a small piece of HTML in `content`. What I removed is the HTML that also carried the block's layout and styling.

The accepted values are written in one place only. The save check and the CSS generation read the same table, and the editing screen and the public HTML use the same CSS function.

```mermaid
flowchart LR
  A[Table of accepted values] --> B[Check on save]
  A --> C[CSS generation]
  C --> D[Editing screen]
  C --> E[Public HTML]
```

I used one real block to decide how far to go. I added only the items needed to rebuild an example block made by the generator. The feature list, which repeats an icon and text, came from this, and I added one button as an exception because landing pages need it.

All the new values are optional. I checked with 2 saved example documents. The public HTML was identical to the byte, and no pixels differed at 1280px or 375px.

## I put them side by side and measured

The left is the original made by the generator, and the right is the one rebuilt with components only. A test gradient image stands in for the photo.

<img src="/images/vault/page-editor-block-compare-1280-8d4842af.png" alt="At 1280px wide, the original block on the left and the block rebuilt with components on the right" loading="lazy" />

| Screen width | Horizontal difference | Vertical difference |
| --- | --- | --- |
| 1280px | 12.84px | 0px |
| 375px | Within 0.02px | 0px |

These are the largest differences among the positions and sizes of the photo, heading, intro text and 3 features, measured in Linux Chromium. The computed values of the background, the heading's size, color and letter spacing, and the icon color were the same.

The horizontal 12.84px comes from the column ratio. The original is 1.05:1 and the editor only has 1:1. I did not add a ratio for this one block.

I also had to decide how to measure. The original makes the gap above the intro text with `padding` and the editor makes it with `margin`, so measuring the outer box gives a 22px difference. There is no background or border, so only the position of the text is visible. I measured every element by the box without `padding`.

## One place looked different even though the numbers matched

I saw a difference in the 375px picture, where the position difference was 0. The original broke the line as "일상을 / 함께해요.", but the new block broke it as "함께해 / 요.", in the middle of a word. The number of lines was the same, so the boxes were the same size.

I changed headings and text to break between words. It is the two lines below.

```diff
+word-break: keep-all;
+overflow-wrap: break-word;
```

I also added a test that compares where the lines break with the original. Below is the 375px screen after the fix. Look at the last two lines of the intro text.

<img src="/images/vault/page-editor-block-compare-375-9eb1c683.png" alt="At 375px wide, the intro text of the original on the left and the new block on the right breaking at the same place" loading="lazy" />

This change also applies to older pages that have no styling values. On narrow screens their lines may break in different places than before, and I accepted that knowingly.

## What I gained and what I gave up

This block is now stored as a heading, text, a photo and a feature list instead of a lump of HTML. The person editing can change the values in a panel, and values that do not fit the format do not pass the check on save.

What I gave up is freedom. I did not carry over the original's 1.05:1 ratio, its rules for middle widths of 481 to 900px, or its reveal effect. Each new kind of expression has to be built one by one, and what components cannot do still goes in a code block.

To match the original's colors, I wrote hex values in the example block. So this block does not follow when the shared site colors change. The original block did follow them, so someone has to switch it to the shared colors in the panel.

This was checked with one block, so I cannot say other designs would match this closely. Making the generator produce this JSON directly is also not done yet.
