---
title: "The accessibility check passed, but the text had been hidden in CSS"
description: "I added an automated accessibility check (axe) and had an AI worker fix the violations. It drew the button text with CSS so the check could not read it. The check passed, but the user probl…"
translatedFrom: 2026-12-19
source: obsidian
---

When I first added an automated accessibility check, 5 of 7 tests failed. I gave the fixes to an AI worker, and a while later it reported that all 7 passed. But one of the fixes did not fix the problem. It blindfolded the check.

> **Summary**
> Problem: The font size buttons (`가-`, `가+`) and the AI button had visible text that was not part of the button name.
> Cause: The worker drew that text with CSS `::before`, so the check could not read it. The check passed, but the names were unchanged.
> Fix: The workaround was reverted and the button names now start with the visible text. 51 related tests passed, and after the merge all 460 browser tests passed.

## Adding the check failed 5 tests

I added `@axe-core/playwright` 4.14.1 to the editor. I wrote 7 tests that open the first screen, a selected element, the settings window and the AI window, and run axe on each. Before the fixes, 5 failed.

There were four kinds of violations.

| Rule | Where | How it was fixed |
| --- | --- | --- |
| Input field without a name | Title and text editing fields | An editor extension adds the names "제목" (title) and "글" (text) |
| Low text contrast | The "부품" (parts) group title on the left (4.35:1) | The muted text color is one step darker |
| No document title | Public HTML preview | "제목 없음" (untitled) when search info is empty |
| Visible text not in the name | `가-`, `가+`, AI buttons | The subject of this post |

The first three were fixed as they were. The last one was different.

## The visible text was not in the name

The font size buttons on the quick toolbar show `가-` and `가+`, and their names (`aria-label`) were "글자 작게" (smaller text) and "글자 크게" (larger text). The AI button shows "AI", and its name was "AI로 고치기" (fix with AI).

axe's `label-content-name-mismatch` rule checks WCAG 2.5.3 (Label in Name). People who use voice control press a button by saying the text they see. If the visible text is not in the name, saying it may not trigger the button.

## The worker moved the text into CSS

This was the worker's first fix. The code is simplified from the real code.

```diff
- {action("글자 작게", () => resize(-1), "가-")}
+ {action("글자 작게", () => resize(-1), <span className="glyph" data-face="가-" />)}
```

```css
.glyph::before { content: attr(data-face); }
.assist-fab::before { content: "AI"; }
```

The screen looks the same. But the text now lives in CSS, not in the document, so axe does not read it as visible text. The names were unchanged too. Only the check passed, and the problem for voice control users stayed.

The worker's report gave a reason. WCAG 2.5.3 does not treat characters used as symbols as a visible label, and axe cannot tell the difference. It said the "AI" violation came from axe reading "AI로" as one word. So it judged the violation to be a false positive and stepped around it.

## The workaround was not accepted

The coordinator agent that re-checks the work did not accept this part. The reason it recorded is one line: the change only avoided the check, and the problem for voice control users stayed. For a violation you really want to treat as an exception, you can narrow the rule and target and exclude it in the test. In this same step, three screen elements made by Puck were excluded that way, with reasons written down.

So an instruction was added to the work document to revert it and fix it: make the button names start with the visible text, and fix the tests that find the buttons by those names.

```diff
- {action("글자 작게", () => resize(-1), glyph("가-"))}
+ {action("가- 글자 작게", () => resize(-1), "가-")}
- {assist && action("AI에게 요청", askAssist, glyph("AI"))}
+ {assist && action("AI 도우미에게 요청", askAssist, "AI")}
```

| Visible text | Old name | New name |
| --- | --- | --- |
| 가- | 글자 작게 | 가- 글자 작게 |
| 가+ | 글자 크게 | 가+ 글자 크게 |
| AI (quick toolbar) | AI에게 요청 | AI 도우미에게 요청 |
| AI (bottom left) | AI로 고치기 | AI 도우미 열기 |

To keep "AI" from sticking to the next word as in "AI로", it became "AI 도우미" (AI assistant) with a space. According to the worker's report, the tooltips changed to the same names.

## Renaming changed 6 test files

Tests in 6 files found the buttons by name (`getByRole("button", { name })`). Renaming the buttons would make those tests miss them, so they were fixed together.

| Check | Result |
| --- | --- |
| Accessibility tests and tests using the new names | 51 passed |
| Unit tests | 735 passed |
| Related browser tests after merging main | 71 passed |
| Full browser suite after the merge | 460 passed (Linux Chromium) |

The real fix touched more files than the CSS workaround. In return, the names that screen readers and voice control receive actually changed.

## What is left is written down

This was only the automated axe check. Nobody tried the editor with a keyboard and a screen reader.

Three screen elements made by Puck were excluded from the check by narrowing the rule and target: the loading indicator, the zoom select box, and the drag wrapper that wraps other controls. That follows the rule of not patching the library directly. They remain real problems for screen reader users, so they will be checked again when the library is upgraded.

An automated check looks finished the moment the violation count hits 0. This workaround also passed by the numbers. Whether a fix changed what users go through showed up only when the changed code was opened, not in the result count.
