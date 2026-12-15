---
title: "Clicking Save dropped the last character, and the cause I wrote down as 200ms was 50ms"
description: "I reproduced a bug where saving right after typing dropped the last character, every time, by pausing the clock. My first fix removed the alignment from text nobody had touched and failed t…"
translatedFrom: 2026-12-15
source: obsidian
---

At the end of part 4 I noted that "characters typed within 200ms before saving might be dropped." A title had once been saved with its end cut off, but I had not confirmed the cause. This time I checked that guess first. The number was wrong, and my first fix broke other text.

> **Summary**
> Problem: Clicking Save right after typing dropped the last character from the saved result.
> Cause: The Puck text editor passes input to the saved data 50ms late, while the Save button read the data at the moment of the click.
> Fix: Right before saving, I write in the content of the editor that was just typed in. The paused-clock reproduction test went from failing 5 out of 5 runs to passing all 10.

## Clicking right after typing dropped it 1 in 5 times

I am building this editor on top of Puck, which I adopted in part 2. I wrote the code together with an AI coding tool, and it is still a test app that has not gone into production.

First I turned "a person clicks Save right after typing" into a test. It types ` 끝` at the end of a text and presses the Save button immediately with `dispatchEvent("click")`, skipping Playwright's click waits.

It failed 1 out of 5 runs. The saved result was `<p>둘째 </p>`. The space made it in, and only `끝` was missing.

## It was 50ms, not 200ms

I opened the code where Puck passes the editor content to the saved data. I simplified the real code.

```js
// Puck 0.24.2 text editor (simplified)
const [debounced, setDebounced] = useDebounce(null, 50, { leading: true, maxWait: 200 });
// on every input setDebounced(html); when the value changes, onChange(html) puts it in the saved data
```

200 was only the upper bound on the interval while you keep typing. When you stop, the last value goes through 50ms later. And because of `leading: true`, the first character typed after a pause goes through right away.

The failed result showed exactly this. The space, the first input, went through right away, and the `끝` typed after it was still waiting out the 50ms. The Save button read the data in between.

In the diagram below, look at where `끝` is held.

```mermaid
sequenceDiagram
  participant U as User
  participant E as Text editor
  participant S as Saved data
  U->>E: types a space
  E->>S: passes it right away
  U->>E: types 끝
  Note over E: waiting 50ms
  U->>S: clicks Save, reads the current data
  E->>S: passes 끝 50ms later
```

1 in 5 was too weak for a test. So I paused the clock with Playwright's `page.clock`, then typed and clicked Save. With the clock paused the 50ms timer never fires, which is the same as a person clicking within 50ms. After this change it failed all 5 runs with the same result.

## The first fix changed text nobody had touched

Puck keeps the editor being edited in its internal store but does not expose it through the public API. So I had our own Tiptap extension remember the editor, and the Save button writes that editor's `getHTML()` into the data before reading it.

At first I remembered the last focused editor. The new test passed, and the Korean input test group that used to be flaky passed 198 out of 200 runs. But when I ran the full suite, one of 119 tests failed.

| | Saved text |
| --- | --- |
| Original data | `<p style="text-align: center">첫째</p>` |
| After opening and only saving | `<p>첫째</p>` |

This editor turns alignment off in the formatting toolbar and sets it in one place, the style values. So the editor does not read the alignment style of older text, and `getHTML()` returns HTML without it. The first fix overwrote even text the user had not edited with this HTML.

## Only the editor that was just typed in

When Puck puts content from the saved data into the editor, it uses `setContent(content, { emitUpdate: false })`. So Tiptap's `onUpdate` fires only for input the user typed. I changed the extension to remember that input instead of focus. I simplified the real code.

```diff
-  onFocus() { focusedText = this.editor; },
+  onUpdate() { lastTyped = { editor: this.editor, at: Date.now() }; },
+
+export const pendingText = () =>
+  lastTyped && Date.now() - lastTyped.at < 300 ? lastTyped.editor : undefined;
```

The Save button writes that editor's HTML only when `pendingText()` returns one. 300ms is set longer than 200ms, the upper bound on Puck's interval. Within that window the value I write is the same one Puck is about to pass, and anything older has already been passed by Puck, so I leave it alone.

Delaying the save by about 250ms was another option. The code is shorter, but it leaves the order in which React renders during the delay up to timing as well. The current approach reads the editor content at the moment Save is clicked.

There are things I gave up. 300ms is a number matched to an internal value in Puck 0.24.2, so I have to look at it again when upgrading Puck. It only fills the `content` prop of the selected item, so if a component starts using the text editor for another prop, that needs work too.

## All 119 tests passed

| | Before | First fix | After |
| --- | --- | --- | --- |
| Save right after typing (paused clock) | failed 5 of 5 | passed | passed all 10 |
| Saving older text with alignment | passed | alignment removed | passed |
| Full suite | passed | 118 of 119 | all 119 passed |

These are results from Playwright on Linux Chromium. After the fix, the 20 Korean input simulation tests passed again as well.

I also fixed the other item left over from part 4. On a page with no text, adding the first text briefly showed a placeholder text box in the properties panel too, and it is now locked like the canvas. Instead of the whole canvas as in part 4, I put `inert` only on the placeholder element, so the same code covers both places.

Some things remain. The 2 failures in the first 200-run batch of the Korean input tests were in the test that presses Ctrl+Z right after typing in a title. I ran it 280 more times and it did not reproduce, and I did not find the cause. I have also not checked clicking Save in the middle of composing Korean, or a real Windows input method.

The next post is about block HTML. I will write about changing only the characters a customer edited and leaving the rest of the HTML as it is.
