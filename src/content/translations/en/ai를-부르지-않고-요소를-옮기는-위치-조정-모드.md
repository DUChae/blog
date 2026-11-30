---
title: "A repositioning mode that moves elements without calling the AI"
description: "This post covers the most recent feature so far: a repositioning mode added on October 30 that lets users move elements directly in the preview without a single AI call, and how those moves are written back into the source code."
translatedFrom: 2026-11-28T11:11:46.081Z
---

This post covers the most recently built feature in the development so far. It's the repositioning mode added on October 30, and what sets it apart is that moving an element never calls the AI.

## Why move things without the AI

In a generated result, I often want to move a button a few pixels to the left or a heading slightly up. Asking the model in words every time takes time, costs money, and may change something other than what I asked to move.

So I chose to handle these edits instantly, with no AI round trip. When the user moves something directly in the preview, rules update the code.

## How it's used

You select an element in the preview and move it with the arrow keys. Each arrow press moves it 1 pixel, 10 pixels with Shift, and pressing 0 puts it back where it was. A panel at the bottom of the screen shows the movement so far; confirming writes it into the code, and canceling reverts it.

On confirm, a notice shows how many elements were updated and that no AI was used. If you select an element this mode doesn't support, it tells you to ask the AI through the select-and-edit feature.

## How a move on screen gets written into the code

The key is knowing which tag in the source code an element in the preview corresponds to. Before rendering, a copy of the code is made in which every opening tag carries its position in the source as an attribute, and that copy is used for the preview. When you select an element on screen, that attribute tells you right away which tag in the code it is.

Next comes deciding how to move it. There are several ways to move by the same amount, so candidates are generated in priority order. Changing the margin comes first, because it actually changes the layout. A position offset is the fallback.

```ts
if (!centred || !dx) candidates.push({ ...marginX, ...marginY });
if (dx && dy) candidates.push({ ...offsetX, ...marginY });
candidates.push({ ...offsetX, ...offsetY });
```

There's one exception. An element with equal left and right margins is usually centered, so switching it to a fixed pixel margin would only be right at the current width. For such elements, horizontal moves use an offset instead of a margin. Elements fixed to the screen aren't supported.

Candidates aren't just calculated. Each one is actually applied in the browser, checked to see that the element lands exactly in place and its neighbors don't get pushed, and the first candidate that passes is used. In the code, if the element already has a style rule, that rule is edited; otherwise the change goes onto the tag as an inline style.

## Problems I hit

### Elements went outside their parent

At first an element could move anywhere. The problem is that the position you see on screen and the position the builder interprets can diverge. An element that goes outside its parent can be treated by the builder as part of a different container.

So I limited movement to the area inside the border of the immediate parent. When the element reaches the parent's edge, the movement shrinks, and an element already sticking out can still move back inside. Movement is truncated to whole pixels so sub-pixel gaps don't push it outside.

The same change fixed one more thing. If a parent wraps only this element, tight to its edges, there's no room to move. What the user wants to move is usually that wrapping parent, so in that case the wrapping parent is selected automatically.

### It was hard to tell how far something had moved

While nudging with the arrow keys, I couldn't judge the spacing to the surroundings by eye. So I made it draw the spacing to nearby elements and alignment guides while moving.

It shows the distance in pixels to the nearest sibling above, below, left, and right. If there's no nearby sibling, it shows the distance to the parent's inner edge. Lines where an edge or center lines up with a sibling or the parent are drawn as alignment guides. Rendered boxes sit at fractional positions, so differences smaller than 0.5 pixels count as equal.

## What I verified and what I didn't

The pure calculation parts of this feature have tests: source position marking, inline style editing, finding and editing existing rules, computing move candidates, clamping inside the parent, and computing spacing and alignment guides. Today I reran this module's tests and confirmed that all 18 pass.

On the other hand, there are no automated tests for the flow a person uses in a real browser. Applying and checking candidates and drawing lines on screen are areas that have to be checked visually.

The next post covers the operational side that supported this tool outside its features: groupware login, job history, and managing the server after deployment.

---

*This post was originally published on Velog on 2026-11-05. Original (Korean): [AI를 부르지 않고 요소를 옮기는 위치 조정 모드](https://velog.io/@du-log/ai를-부르지-않고-요소를-옮기는-위치-조정-모드)*
