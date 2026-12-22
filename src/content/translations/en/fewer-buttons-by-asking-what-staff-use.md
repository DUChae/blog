---
title: "Told there were too many buttons, I asked what staff actually use before removing anything"
description: "As features landed one PR at a time, a block card grew to five buttons and settings could be opened from several places. I kept every feature, put only what people use up front, and folded…"
translatedFrom: 2026-12-22
source: obsidian
---

"Optimize the UI, and refactor while you're at it." That one line was the whole request. It didn't say which screen was the problem or what was confusing. So I started with questions before touching anything.

> **Summary**
> Problem: As features piled up, a block card had up to five buttons, and the start screen had several ways to open settings.
> Decision: I first asked which features staff actually use and kept only those up front. Nothing was deleted; the rest moved into folds or a "More" menu.
> Result: Buttons on a block card went from 5 to 3, and no feature was lost. In exchange, narrow screens no longer show the model and cost summary.

## Features kept growing, with no rule for tidying them

Through part 23 and part 24, the block library gained a button with almost every PR. Copy JSON, copy for the old editor, convert to JSON, mark done and delete all sat in one row on the card header. On mobile that row wrapped into three.

Above the cards sat the admin tools, the daily generation count, the reservation board, and then three rows of chips for status, format and category. At mobile width, the first block was pushed below the first screen.

<img src="/images/vault/ui-cleanup-top-before-5f87cc37.png" alt="ui-cleanup-top-before" loading="lazy" />

The main generation screen was similar. Six start modes sat side by side, and settings could be opened from the top bar, a summary line on the start screen, and a "change settings" link in every input tab. After generation there were two buttons for "previous version" (‹ and an undo icon), and the pick-an-element-to-edit toggle existed in both the sidebar and the preview toolbar.

## There were three ways to go

I weighed how to decide which buttons to clear away.

| Option | What it does | The catch |
|---|---|---|
| Delete unused features | Buttons and code both shrink | There is no record of who doesn't use what. Occasional users get stuck |
| Hide by permission | Regular staff don't see admin tools | Needs new permission checks, and blocks things anyone can do today (changing the daily count) |
| Keep what's used up front, fold the rest | Features stay; only visible buttons shrink | Folded features take one more click |

## Ask first, then fold

To avoid guessing, I asked the user one question at a time: what they do most in the block library, which of the six start modes they use, how to split the settings dialog, and whether duplicate buttons could go down to one.

The answers were clear. In the block library people mostly look at captures, take blocks to use, and make reservations; admin features like export are rarely used. Of the six start modes, they picked four. I split things along those answers like this.

```mermaid
flowchart TD
    F[A button on screen] --> Q1{Used often?}
    Q1 -- yes --> A[Keep it up front]
    Q1 -- no --> Q2{Another button does the same thing?}
    Q2 -- yes --> B[Keep one, remove the other]
    Q2 -- no --> C[Fold it or move it into a More menu]
```

On the block card I kept only the take-it button (copy for the old editor) and open in editor. Copy JSON, convert to JSON, mark done and delete moved into a "More" menu. The two images below are the header of the same block. The gray box hides the copy button because its label contains the service name.

<img src="/images/vault/ui-cleanup-card-before-5f6e040d.png" alt="ui-cleanup-card-before" loading="lazy" />

<img src="/images/vault/ui-cleanup-card-after-a7801ab0.png" alt="ui-cleanup-card-after" loading="lazy" />

The area above the cards became two tabs, "Blocks" and "Auto generation and reservations". The daily count, reservation board, activity log and admin tools moved to the second tab. The format filter became one select instead of three chips.

<img src="/images/vault/ui-cleanup-top-after-1c6843d4.png" alt="ui-cleanup-top-after" loading="lazy" />

The main screen followed the same rule. The two start modes they said they don't use now sit under "Show 2 more modes". The fold is a single flag on the data (simplified).

```diff
 {
   id: "text",
   name: "텍스트 프롬프트",
   icon: <LuFileText />,
+  folded: true,
 },
 ...
-{ENTRY_SHEETS.map((sheet, index) => {
+const sheets = ENTRY_SHEETS.filter((sheet) => foldedOpen || !sheet.folded);
+{sheets.map((sheet, index) => {
```

Duplicate buttons went down to one. Settings open only from the top bar, the previous version is reached with the ‹ button in the preview or Ctrl+Z, and the pick-an-element toggle lives only in the preview toolbar. The settings dialog keeps "how many to make" and "AI for new screens" open, and folds the other four items under "Advanced settings".

## What I got and what I gave up

I tidied the code along the way. From the 512-line block library file I split out the card (144 lines) and the auto generation tab (190 lines), leaving the original at 296 lines. Once the extra settings buttons were gone, I also deleted the props that were passed down several layers just to reach them. The main screen PR removed 258 lines and added 154 across 17 files.

| Place | Before | After |
|---|---|---|
| Buttons on a JSON block card header | 5 | 3 (the rest inside More) |
| Start modes shown on the start screen | 6 | 4 plus an "other modes" toggle |
| Items shown in the settings dialog | 6 | 2 plus "Advanced settings" |
| Icons around the sidebar input after generation | 4 | 1 (add image) |

I got these numbers by counting in the code and on screens run with fake data.

There were costs. The biggest is narrow screens. The model and cost summary in the top bar only shows at 1280px and wider; below that, the start screen summary line used to fill in. With that line gone, narrow screens have nowhere to see the model, the number of variants, or the cost limit. Making two variants doubles the cost, so bringing that back is left as the next task.

Splitting into tabs has a cost too. Switching tabs unmounts the hidden one, so values picked in a reservation slot and an unsaved daily count are lost. I confirmed this in the code but didn't click through it on screen. On mobile, picking an element to edit now means choosing it on the preview side and then switching to the work tab. And the card's "More" and the list's "Load more" sit on the same screen, which may be confusing.

Here is what I checked. Lint, type checking, frontend and backend tests, and CI all passed. In a browser with fake data I compared admin and regular staff screens before and after at desktop and mobile widths, and I saw the new labels in the deployed files. I haven't yet measured whether staff actually get lost less on the new screens.
