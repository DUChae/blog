---
title: "A test failed 9 times out of 12, and it was the page that had moved 240px, not the panel"
description: "A test kept failing because the left panel seemed to be missing after picking a spot for the AI to edit. The panel was fine. Playwright was trying to click a button in a dialog that was sti…"
translatedFrom: 2026-12-28
source: obsidian
---

When you pick a spot for the AI to edit in the editor, both side panels fold away and open again after you pick. But the test that checks "after picking, the Add section button in the left panel is visible" failed 9 times out of 12. At first I called this "the panel does not come back", and that name was already wrong.

> **Summary**
> Problem: After picking, the test failed 9 out of 12 times because a button in the left panel was not on screen.
> Cause: Playwright was trying to click a button in a dialog that slides up for 0.2 seconds. Its fourth attempt scrolled the outer page by 240px to align the button to the top of the screen.
> Result: I changed only the test so that it clicks after the dialog stops moving, and it passed 12 out of 12 times (local Chromium).

## The failure pointed at the panel

This was the line that failed. It checks whether any part of the button is inside the screen, and the visible ratio came out as 0.

```ts
await expect(addSection).toBeInViewport();
```

I had just made large changes to the AI feature, so I suspected my change first. I repeated the same test on the code from before the change. The table shows what I measured.

| Condition | Failures |
| --- | --- |
| Changed code, 12 repeats | 9 |
| Code before the change, 12 repeats | 11 |
| Changed code, 5 repeats with no parallel runs | 5 |

It was not caused by this change, and not by tests running in parallel. The problem had been there already.

In part 8, a flaky test was pointing at a real bug. So this time too I started with the product side, the code that folds and opens the panels.

## The failure disappeared when I waited in order to record it

I wrote a separate test to record the panel state, and both times the panel came back normally. The button was in its place too. Looking back, there was a reason. I had added waits at each step so I could record after the screen settled, and those waits were removing the problem.

So I left the failing test as it was and only added recording to it. A `MutationObserver` logged when the panels folded and opened, and at the end I printed the position of the button and all its ancestors.

```text
folded   left false  right false
opened   left true   right true
button   y = -202
html     scrollTop = 285
```

The panel opened correctly every time. The button was just 202px above the screen. What had moved was not the panel but the outer page.

The outer page can scroll because of how the test app is built. Developer tools sit below the editor, so a 1285px document lives in a 1000px high screen. Scrolled all the way down, that is exactly 285px.

## It was not my code that scrolled

The next question was who scrolled. I wrapped `scrollIntoView` and `focus` to log whenever the scroll value changed, and nothing was logged. Before the helper function that starts picking, the value was 45px. After it, 285px.

The helper opens the AI dialog, clicks "확인하고 사용하기" (confirm and use) in the notice, and clicks "페이지에서 고르기" (pick on the page). I logged the scroll value and the dialog position on every frame, and the value jumped at the moment of the second click.

```text
time(ms)  scrollY  top of dialog
  92        45       772
 175        45       760
 275        45       753   ← dialog has finished sliding up
 393        45       753
 414       285       513   ← the page is pushed here
```

Turning on `DEBUG=pw:api` for the same click showed the order of events. This log is shortened for reading.

```text
attempting click action
  element is not stable
retrying click action
  element is not stable
retrying click action, waiting 20ms
  element is not stable
retrying click action, waiting 100ms
  element is visible, enabled and stable
  scrolling into view if needed
```

The AI dialog slides up 12px over 0.2 seconds when it opens. Playwright does not click a moving element, so it put the click off three times and clicked on the fourth attempt.

What I had been missing is that the way it scrolls changes with every retry. The code of the installed Playwright 1.66.0 had this (simplified, with shortened names).

```js
const scrollOptions = [
  undefined,             // first attempt: scroll only if needed
  { block: "end" },      // second: align to the bottom
  { block: "center" },   // third: align to the center
  { block: "start" },    // fourth: align to the top
];
const option = scrollOptions[retry % scrollOptions.length];
```

The first three attempts were "still moving", so they never got as far as scrolling. Only the fourth reached the scroll step, and its method was "align to the top". The button was already visible, but the page was scrolled to its end to bring the button to the top.

As the diagram shows, the cause and the failing line were quite far apart.

```mermaid
flowchart TD
  A[AI dialog slides up for 0.2 s] --> B[Click put off three times: still moving]
  B --> C[Fourth attempt: align button to the top]
  C --> D[Outer page goes from 45px to 285px]
  D --> E[Click succeeds, test goes on]
  E --> F[Panel opens normally]
  F --> G[Fails because the button is above the screen]
```

The click succeeded, so there was no error at that point. The line that checked the panel, much later, failed instead.

## I made it click after the dialog stops

The fix is one line in the test's helper function. It waits for the animations on the dialog to finish and then clicks.

```diff
 const pick = async (page) => {
   await start(page).click();
+  await panel(page).evaluate(el =>
+    Promise.allSettled(el.getAnimations().map(a => a.finished)));
   await agree(page).click();
   await pickOnPage(page).click();
 };
```

Adding `waitForTimeout(500)` also stopped the scroll. But that number is not tied to the length of the animation. If someone later makes the animation 0.6 seconds long, the same failure can come back. `getAnimations()` looks at the animations actually running, so the test does not need to know the length.

I did not change the product code that folds and opens the panels. There was nothing to fix.

## Result

| Check | Result |
| --- | --- |
| Fixed test, 12 repeats | 12 passed |
| 32 AI-related browser tests | All passed |

I ran these only in local Chromium, and I have not run the full browser test suite yet. I also did not look for other tests that click a button in a dialog that is still opening. If a similar flaky test shows up, I plan to log the scroll value first.

I did the investigation and the fix together with an AI agent. What held us up longest was not the code but the name "panel problem". The failing line was checking whether the button was on screen, not whether the panel had opened.
