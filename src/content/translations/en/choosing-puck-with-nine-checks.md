---
title: "I tested an open source editor against nine conditions, and read literally, it failed one"
description: "To decide whether to build a page editor on Puck, I wrote six required and three optional conditions first. How I changed one criterion and adopted it after forbidden drops were not rejecte…"
translatedFrom: 2026-12-15
source: obsidian
---

I set a rule that a section cannot be placed inside a column, then ran a test that dragged a section into a column on purpose. Nothing was supposed to happen. Instead the section neither disappeared nor got rejected. It went into another spot nearby.

I was testing Puck, an open source page editor for React. Read literally, the criterion I had written in advance meant it failed right there.

> **Summary**
> Problem: reading the docs was not enough to decide between writing drag editing myself and using Puck.
> Method: I wrote six required conditions, three optional ones and a five-day limit first, then judged each with a test app.
> Result: I changed the criterion for the placement rule once and adopted it. I put the cost of filling the gaps at 2.5 days (partly an estimate).

## Three things were missing from the docs

One of the priorities from part 1 was to write as little code as possible myself. Puck already has dragging, undo and a property panel, and it is MIT licensed, so it became a candidate.

But it is still before 1.0, and I could not find some of what I needed in the docs: how to give different values per screen size, whether elements can move into a column of another section, and how to export static HTML.

These were the options.

| Option | Upside | Concern |
| --- | --- | --- |
| Use Puck as a dependency | Dragging and an editing screen right away | Limited ways out when something does not work |
| Copy Puck and modify it | Anything can be changed | I take on all of that code |
| Build it with dnd-kit and Tiptap | Full control of the behavior | The most code to write myself |

## I looked at whether it passed, not whether it looked good

I wrote the conditions before building the test app. If any required condition failed, I would build my own. If an optional one failed, I would write down the cost of filling it in. The time limit was five days, and the cap on the cost of filling gaps was also five days.

| Type | Condition | Result |
| --- | --- | --- |
| Required | Drag elements to four places, such as the same row, another section and below an image | Passed all 4 |
| Required | Nothing lands in a forbidden place | Passed after changing the criterion |
| Required | Korean input | Passed, with a reduced check |
| Required | Produce static HTML without a browser | Passed, two runs gave the same output |
| Required | First-screen JS and CSS at 400KB or less | Static bundle 252.7KB |
| Required | No external requests | 0 external out of 16 requests |
| Optional | Change column layouts | Built and added |
| Optional | Separate desktop and mobile padding | Built and added |
| Optional | Korean UI | Some English remains |

For dragging, Playwright imitated real mouse movement, and I checked the element's position in the data after the drop. Below, the text in the first column is being dragged to the third. The blue line in the third column is where it will land.

<img src="/images/vault/page-editor-drag-insert-line-5e802d57.png" alt="Test app screen while text from the first column is dragged to the third, with a blue insertion line in the third column" loading="lazy" />

## It did not reject, it moved to the nearest place

My criterion was "after dropping on a forbidden place, the data is the same as before the drag." I tried six times and the data changed all six times. Instead of rejecting a forbidden spot, Puck found the nearest allowed position and put the element there.

| Attempt | Expected | Actual |
| --- | --- | --- |
| Drop a heading on section padding | No change | Went into a column of the first section |
| Drop a row inside a column | No change | Went to the front of the section's rows |
| Drop a section inside a column | No change | Sections changed order |

There were two things to check here: whether the structure breaks, and how much it costs to change this behavior.

A forbidden arrangement did not occur in any of the six attempts. Changing it to "nothing happens on drop", on the other hand, was not possible with the public API and meant touching the drag handling. I estimated that at 1.5 to 2 days.

So I accepted the behavior and changed the test's criterion to "zero forbidden arrangements." I wrote at the very top of the results document that the criterion had changed. I had edited it after seeing the result, so it should not be recorded as if it had passed from the start.

The rule that only sections can sit at the top level was solved with configuration. I put the page content in a slot that accepts only sections, not in Puck's default list. This is simplified code.

```tsx
const config = {
  root: {
    fields: {
      // Only sections can be placed at the top of the page
      sections: { type: "slot", allow: ["Section"] },
    },
    render: ({ sections: Sections }) => <Sections />,
  },
};
```

Before this change, a heading dragged from the list went straight into the top level of the page. That was a real rule violation.

## What I gained and what I gave up

I adopted Puck on December 14, 2026. I decided to use it as a dependency rather than copy and modify it, and to fill in our own components, UI text and saving rules.

What I gained is dragging, the canvas, the property panel and page-level undo. Here is what I gave up.

- I did not get "nothing happens" when dropping on a forbidden place.
- Two area names in the layer panel remain in English.
- For Korean input I did not fill in the whole 40-cell table. I reduced it to a simulated input method test plus typing four risky-looking cases myself, such as clicking elsewhere during composition.

There was something I had missed about the weight. The static bundle was 252.7KB, but opening the editor immediately loads a few of the deferred files, so the total actually received was 372.7KB. That is within 400KB, but with much less room.

I also kept the option of replacing Puck later. I added a test that fails if the packages for the saved format, the components or the public HTML import Puck.

The next post is about a problem I met after adopting it. I typed some text and pressed Ctrl+Z, and the result was different from one press to the next.
