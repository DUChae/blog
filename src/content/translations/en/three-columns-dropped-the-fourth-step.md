---
title: "Switching to a three-column layout dropped the fourth step. The test existed, but I had not run it"
description: "I added 40 section layouts and pushed to main without running the tests. About 1 minute 30 seconds later, the automated check found a bug that made text disappear. This covers how I fixed t…"
translatedFrom: 2026-12-29
source: obsidian
---

After adding 40 section layouts, I pushed to main without running the tests. The type check had passed. The automated check ended in red after 1 minute 35 seconds.

> **Summary**
> Problem: Switching the process section to a three-column layout dropped the last of its four steps.
> Cause: Each column took exactly one item, and nothing handled the items left over.
> Result: I changed it to spread the remaining items evenly across the columns, and the type check and unit tests passed in the automated check.

## Four steps became three

The survey from [the previous post](/blog/signup-survey-full-screen/) has a step for picking section layouts. It keeps the text and photos and only changes where they go.

The process section for the company business type has four steps: inquiry, consultation, proposal, and work. When I switched this section to a three-column layout, "work" did not appear. There was no error. The title and the description were both gone.

This is what the automated check recorded. The lines starting with `-` are the text that disappeared.

```diff
  "문의",
  "상담",
- "정한 일정에 맞춰 진행하고 결과를 함께 확인합니다.",
  "제안",
- "진행",
```

It was on main but had not been deployed to the server. Customers could not have seen this bug.

## I thought every list had three items

The three-column layout splits one list across its columns. The first rule was one item per column.

Before moving the layouts I counted the items for each business type, and most had three. So I assumed they all had three and wrote the rule that way. I missed that the process section has four for the company and construction types.

A type check cannot catch this. Whether there are three items or four, the type is the same array.

## Splitting the list to fit the columns

Each column now takes the number of remaining items divided by the number of remaining columns, rounded up. This is a simplified version of the change.

```diff
- const [item, ...rest] = items;
- items = rest;
- return [item];
+ const size = Math.ceil(items.length / partsLeft--);
+ const part = items.slice(0, size);
+ items = items.slice(size);
+ return part;
```

The items are split like this.

| Items | Before | After |
| --- | --- | --- |
| 3 | 1, 1, 1 | 1, 1, 1 |
| 4 | 1, 1, 1 (one lost) | 2, 1, 1 |
| 5 | 1, 1, 1 (two lost) | 2, 2, 1 |

Another option was to switch to four columns when there are four items. But if the customer picks three columns and gets four, the page no longer matches the picture they chose. The cost is that only the first column holds two items, so the column heights do not match.

## The test was already written

The test that found this bug was written together with the layouts. I had written it and simply not run it.

The test does not look at the three-column layout in particular. It goes through every business type, every section, and every layout, and asks one thing: is the text the same before and after the layout changes?

```ts
for (const industry of industries)
  for (const piece of pieces)
    for (const layout of layoutsOf(piece, industry))
      expect(textsOf(piece, layout, industry)).toEqual(textsOf(piece, original, industry));
```

To ask "does it work with a four-item list", you first have to know that a four-item list exists. "No text disappears" was a question I could ask without knowing that.

After the fix I ran the 63 related unit tests, saw them pass, and pushed again. All 917 unit tests also passed in the automated check. I have not yet checked on screen whether the uneven split looks good.

The check that runs on every push to main covers the type check, the unit tests, and the size of the first screen. Browser tests take a long time, so they only run when started by hand. If this bug had been visible only on screen, the check would have been green. The implementation and the fix were done by an AI coding agent.
