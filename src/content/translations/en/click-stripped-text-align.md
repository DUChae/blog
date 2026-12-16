---
title: "Clicking a paragraph wiped its alignment: the flaky test was a real bug"
description: "Instead of rerunning a flaky alignment test until it passed, I had the cause traced. The editor emits an empty update when you click into text, and my code treated it as typing. A premise I…"
translatedFrom: 2026-12-16
source: obsidian
---

One alignment test failed now and then in the full suite. It passed on rerun, so it would have been easy to move on. In part 4 a flaky test had turned out to be real text loss, so this time I had the cause found before rerunning anything.

> **Summary**
> Problem: Clicking an old paragraph with centered alignment and saving right away dropped the alignment style. Running the test 20 times failed 6 times.
> Cause: Clicking into text makes the editor emit an update with an unchanged document, and the code that rescues the last keystroke before saving treated it as typing.
> Fix: A one-line change to remember only updates that actually changed the document. The same test passed 20 out of 20.

## 6 out of 20 runs lost the alignment

The failing test came from part 6. It loads an old paragraph with centered alignment, clicks it, saves, and checks that the saved document matches the original.

Running just that test 20 times gave 14 passes and 6 failures. All six failures looked the same.

| | Saved text |
| --- | --- |
| Loaded text | `<p style="text-align: center">첫째</p>` |
| Failed save | `<p>첫째</p>` |

The user only clicked and typed nothing, yet the saved document changed. That makes it a bug real users could hit, not a waiting problem in the test. I kept the test as is and went after the cause.

## A click alone produced an update

I went back to the code from part 6. The Puck text editor delays passing input to the save data by 50ms, so the save button reads the HTML of "the editor that just received input" directly. Whether it just received input is tracked with Tiptap's `onUpdate`.

In part 6 I wrote that Puck uses `emitUpdate: false` when it puts data into the editor, so `onUpdate` fires only for user typing. That premise was wrong.

With a temporary log over 20 runs, the 3 runs that lost the alignment all came from the save button's overwrite. And all 100 `onUpdate` calls came from `setEditable`, not from user input.

This is `setEditable` in Tiptap 3.35.2, simplified from the real code.

```js
setEditable(editable, emitUpdate = true) {
  this.setOptions({ editable });
  if (emitUpdate) this.emit("update", { editor: this, transaction: this.state.tr });
}
```

The second argument defaults to `true`, so just toggling editability sends an update. Puck calls `editor.setEditable(editable)` when you click into text. So a click alone was recorded as "just typed".

In the diagram below, follow the path from a click with no input all the way to the overwrite.

```mermaid
sequenceDiagram
  participant U as User
  participant P as Puck
  participant T as Text editor
  participant S as Save button
  U->>P: Click text
  P->>T: Call setEditable
  T->>T: Update with no document change
  Note over T: Recorded as just typed
  U->>S: Save within 300ms
  S->>T: Read getHTML
  Note over S: Overwrite with HTML missing alignment
```

The HTML from the editor lacks alignment for the same reason as in part 6. This editor turns alignment off in the formatting toolbar and sets it only through a style value, so the editor does not read the alignment style of old text. Saving within 300ms of the click let that HTML overwrite the original.

That also explains why only 6 of 20 runs failed. The test saves right after clicking, and whether it landed within 300ms varied from run to run.

## Remember only updates that changed the document

A Tiptap update comes with its transaction. Real typing always changes the document, and the empty transaction from `setEditable` does not. So I made it remember the editor only when `docChanged` is true.

```diff
 const trackFocus = Extension.create({
   name: "trackFocus",
-  onUpdate() { lastTyped = { editor: this.editor, at: Date.now() }; },
+  // setEditable also emits update without a document change, so remember only real changes.
+  onUpdate({ transaction }) {
+    if (transaction.docChanged) lastTyped = { editor: this.editor, at: Date.now() };
+  },
 });
```

Having Puck call `setEditable(editable, false)` would also work, but that means changing Puck's code. I chose the option that stays inside our own extension.

The only thing this changes is what counts as input. The two tests from part 6, saving right after typing keeps the last character and the Korean IME composition simulation, should still pass because real typing changes the document. So I reran them too.

## 20 out of 20 passed

| | Before | After |
| --- | --- | --- |
| Click old aligned text and save (20 runs) | 14 passed, 6 failed | All 20 passed |
| Save right after typing, Korean composition, save and publish tests (3 runs each) | Passed | All 90 passed |

These results are from Playwright on Linux Chromium. The reproduction, temporary logging and fix were done by the AI coding agents that split the work on this project.

The sentence in part 6 saying it fires "only for user typing" is now confirmed wrong. I had looked only at `setContent`, which puts data in, and did not check whether the same editor could emit an update through another path. This fix is also verified only on Tiptap 3.35.2 and Puck 0.24.2, so it needs another look when either is upgraded.

The next post is about deciding to store menu links by number instead of by name.
