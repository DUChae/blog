---
title: "We copied a start screen from memory, then went to look at the real one and rebuilt it"
description: "I built a full-screen survey that lets new customers pick their first page by answering questions. This covers what changed after clicking through the service we were copying, why the previ…"
translatedFrom: 2026-12-29
source: obsidian
---

I was building a survey that lets new customers pick their first page. The plan was to use Squarespace as a reference, but the AI agent doing the implementation built it from what it already knew, without looking at the real screen. The result did not look similar, so I told it to go there, look, and build it again.

> **Summary**
> Problem: Customers who had just signed up never saw a screen asking what they liked, and ours did not match the service we were using as a reference.
> Fix: I turned it into a full-screen flow with 2 questions and 5 picking steps, and made the preview and the final page come from one function.
> Result: The 11 browser tests for the survey passed on local Chromium. The server side is not connected yet, so customers cannot see it.

## New customers never saw the survey

We already had a screen that asked questions and showed drafts. But it only opened on an empty site that had never been saved or published.

When someone signs up, the server publishes a default page for their type of business right away. So a new customer's site is almost never empty, and the survey did not open. I set a new contract: the server tells the editor that the site has not been touched yet, and the editor opens the survey.

I also dropped the idea of choosing one of three drafts. Three looked like too few, and I wanted customers to pick the header and footer themselves.

## What I built

### We clicked through everything before the sign-up wall

You can see the first two questions of the Squarespace start flow without an account. Clicking through it showed things that reading about it had not.

| Seen directly | Our first version | Rebuilt version |
| --- | --- | --- |
| It uses the whole screen | A dialog in the middle | Full screen |
| Clicking a business type moves straight to the next question | You had to press "Next" | Clicking moves on |
| The photo changes to match the business type | No photo | The photo on the right changes |

The steps after that need an account. From there on we matched the screens shown in published reviews. The later steps may therefore differ from what the service looks like today.

This is the rebuilt first question. The question is on the left, the answers are in the middle, and a photo for the chosen business type is on the right.

<img src="/images/vault/start-survey-question-65c16e73.png" alt="start-survey-question" loading="lazy" />

Some things are different on purpose. I left out the step for adding pages because sign-up already creates the menu, and I added a step for picking the header and footer.

### The preview and the final page come from one function

If the page you see while choosing differs from the page you get, you cannot trust the survey. So the two are not drawn separately. They use the result of the same function. In the diagram below, the paths split only at the very end.

```mermaid
flowchart LR
  A[Answers: business, purpose, mood] --> C[Function that builds the first page]
  B[Values picked by hand] --> C
  C --> D[Preview]
  C --> E[Finish]
```

Finishing puts the result in all at once. If you do not like it, a single undo takes you back.

### Only hand-picked values are remembered

When you change the business type, the suggested colors and sections should change too. But a color the customer chose on purpose should not.

Suggestions are not stored. They are recalculated every time. The only values stored are the ones the customer clicked. This is simplified code.

```ts
type Picks = { blocks?: Block[]; header?: string; footer?: string; theme?: string };

const wanted = { ...recommend(answers), ...picks };
```

If a field is empty, the suggestion is used. If it has a value, that value is used. You can go back and change an answer, and what you picked by hand stays.

### The wallpaper that follows your typing moves for only a few seconds

On the step where you type a name, the shop name fills the screen like wallpaper. Picking a mood changes the background color.

<img src="/images/vault/start-survey-name-508faf86.png" alt="A shop name repeated in large letters on a maroon background with a sample text card on top, and fields for the name and mood on the right" loading="lazy" />

At first the wallpaper kept moving. Motion that runs for more than 5 seconds with no way to stop it fails an accessibility criterion, so I changed it to move for 3 to 4 seconds on entry and then stop. On devices set to reduce motion, it does not move.

## What I checked and what is left

The 11 browser tests for the survey passed, and I looked at the screens at 1440px and 360px wide. I did not run the full browser test suite, and I have not checked browsers other than Chromium.

After that I added 40 section layouts and a way to pick them from small pictures. I have not checked this part on screen yet. The bug I made while adding the layouts is in [the next post](/blog/three-columns-dropped-the-fourth-step/).

The server still has to send the sign-up information, so I do not know yet how customers will use this survey. The implementation was done by an AI coding agent.
