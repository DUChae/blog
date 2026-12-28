---
title: "You can paste a whole AI answer with HTML in it, but the conversion itself uses no AI"
description: "I built a feature that turns pasted HTML into editable sections. It renders the page and measures it instead of guessing from class names, picks the code out of an AI answer, and follows th…"
translatedFrom: 2026-12-28
source: obsidian
---

I built the first version of a feature that turns pasted HTML into sections, opened the result, and it looked far too different from the original. The content was there, but the colors, text sizes and spacing were not those of the original. I had moved only the content and let the design follow the site.

> **Summary**
> Problem: There was no way to turn HTML you already have into sections you can edit.
> Solution: I render it in an off-screen iframe, measure sizes and layout, and build sections with rules. The conversion never calls an AI.
> Result: For one HTML page I compared, the height at a 1440px width was 1,193px in the original and 1,177px in the result (local Chromium, with the original colors carried over). It is not in production yet.

## Pasting it as a code block meant it could not be edited

Staff already had a way to insert HTML as a code block. But in a code block you cannot click text and photos to edit them as you can in a normal section, and it was not open to customers at all.

These days, people who do not code can also ask an AI for HTML. I took pasting that answer as it is to be the basic case.

Leaving the conversion to an AI was an option, but I left it out. With rules there is no cost per call, and the text is not changed apart from tidying whitespace. In exchange, a layout the rules do not know is stacked vertically instead of being filled in with something plausible.

## What I built

### It renders and measures instead of reading class names

Reading the HTML alone does not tell you what sits side by side. Names like `col-4` or `grid-3` differ from author to author. So I actually render the page in an off-screen iframe and measure positions and sizes.

```mermaid
flowchart LR
  A[Pasted text] --> B[Pick out the HTML]
  B --> C[Drop scripts]
  C --> D[Render in an off-screen iframe]
  D --> E[Measure at 1440px and 390px]
  E --> F[Split into sections, columns, parts]
  F --> G[Save validation]
  G --> H[Preview]
```

I measure at two widths because of text sizes on phones. A size that changes with the screen width cannot be known from one measurement.

The iframe blocks scripts and outside requests. That means pages drawn by scripts, and React code, cannot be converted.

### You can paste the whole AI answer

An AI answer is not only HTML. There is a greeting before it and usage notes after it. If you paste everything as below, only the code is picked out.

<img src="/images/vault/html-import-paste-8900c2ee.png" alt="html-import-paste" loading="lazy" />

Tailwind was harder. This kind of HTML has no CSS, only class names, and I had blocked the script that generates the CSS. Rendered as it is, the page has no styling at all.

So I generate the needed CSS myself with the `tailwindcss` package. The pasted config code is not executed. Only the color names are read, as text. Settings for text sizes or fonts are not read, so those can differ from the original.

The package is downloaded only when this feature is used. The first screen weighs 343.7KB, almost the same as the 343.4KB before this feature.

### Colors follow the site theme by default

Because the first result looked different from the original, I next carried over the colors too. That caused another problem. When you change the theme in the settings, only the imported sections keep their old colors.

So I changed the default. Sizes, spacing and corners follow the original, and colors follow the theme. If you need the original colors, you can turn them on in the dialog. Below, the left is the default and the right uses the original colors. The photos could not be fetched, so substitute photos were used.

<img src="/images/vault/html-import-theme-vs-original-23713a2f.png" alt="html-import-theme-vs-original" loading="lazy" />

If I only removed the colors, a dark section would turn into a white one. So I look at the original background and choose the closest section color.

| Original background | Section color chosen |
| --- | --- |
| Almost white | Default |
| A pale color such as cream | Soft |
| A vivid color such as pink, yellow or blue | Strong |
| Close to black | Very dark |

What I gained is sections that change together with the theme. What I gave up is the mood of the original. As in the picture above, a pink flower shop page turns navy.

### It does not hide what it could not carry over

The result is not inserted right away. It appears as a preview first, with a list of what could not be carried over above it.

<img src="/images/vault/html-import-result-e94992e2.png" alt="html-import-result" loading="lazy" />

Photos on other sites are blocked, so the browser cannot fetch them. At first I planned to leave them empty, but on the public page an empty photo loses its space as well and the layout falls apart. So I insert a substitute photo, and the check before publishing says once more that it is a sample photo.

I do not automatically pick photos that match the type of business. They could be mistaken for photos of the real shop or products.

## It is close, but not identical

I put one HTML page made with our block generator next to its result and measured the heights. These values were measured with the original colors carried over.

| Screen width | Original height | Result height |
| --- | --- | --- |
| 1440px | 1,193px | 1,177px |
| 390px | 2,329px | 2,258px |

Similar heights do not mean the same look. Three columns with slightly different widths, gaps between parts narrower than 16px, and line breaks inside card titles have no field to go into, so they cannot be carried over. Extending the saved format would solve this, but the server validation would have to change with it, so I left it for now.

Unit tests and type checks passed, and I went through the import screens in a browser. I have not rerun the browser tests for the conversion rules since I last changed the rules. I also could not check uploading photos to a real server. I left the implementation to an AI coding agent.
