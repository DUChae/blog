---
title: "Ctrl+Z gave a different result each time because the text had no undo history of its own"
description: "In an editor built on Puck, Ctrl+Z after typing gave an empty field, cut-off text or the old text. A page history recorded 250ms late was handling text undo, so I gave the text its own hist…"
translatedFrom: 2026-12-15
source: obsidian
---

I ran the same test repeatedly, and sometimes it passed and sometimes it failed. The test typed "실행취소" ("undo" in Korean) into an empty field and pressed Ctrl+Z once. Sometimes the result was an empty field, sometimes only "실행취" was left, and sometimes the text from before the edit came back.

> **Summary**
> Problem: pressing Ctrl+Z after typing gave a different result each time. 4 of 20 repeated runs failed.
> Cause: the text editor had no undo history, so the page history, which is recorded late, was rolled back instead.
> Fix: I gave the text its own history and kept Ctrl+Z pressed inside it from reaching the page. All 20 of the same repeated runs passed.

## There were three outcomes

I was adding in-place editing of headings and text on top of Puck, which I adopted in part 2. I worked with AI coding tools on the implementation and checked it with Playwright tests that imitate Korean composition.

The Ctrl+Z test allows two results: the text just typed disappears as a whole, or it stays as it is. If the text is cut in the middle, the test fails.

| Actual result | Verdict |
| --- | --- |
| Empty field | Pass |
| `실행취` | Fail, the text is cut off |
| The text from before the edit | Fail, even the deleted text comes back |

Run once, it often passed. Repeated runs showed that the result depended on timing.

## The text editor was not the one receiving Ctrl+Z

Puck's text field uses Tiptap. Tiptap runs on ProseMirror, and undo has to be added as a separate extension. I opened the list of extensions for the text field in the installed Puck 0.24.2. Bold, lists and links were there, but no undo extension.

So what was handling Ctrl+Z? Puck listens for `keydown` on the whole document, and when Ctrl+Z arrives it rolls the page history back one step. Even when pressed inside the text, the event went up to the document and took the same path.

This is where time comes in. The page history is not recorded on every change. It is recorded once after changes pause for 250ms.

The diagram below shows how far Ctrl+Z pressed inside the text travels.

```mermaid
sequenceDiagram
  participant U as User
  participant T as Text editor
  participant D as Canvas document
  participant H as Page history
  U->>T: Type characters
  T->>H: Record after a 250ms pause
  U->>T: Ctrl+Z
  T->>D: No extension handles it, so it goes up
  D->>H: Roll back one step
  H-->>T: Text recorded one step earlier
```

So the result of Ctrl+Z was not "before the text I just typed" but "the entry recorded one step earlier." If that entry was recorded in the middle of typing, the result was cut-off text like `실행취`. If it was recorded before the edit, the old text came back.

## I gave the text its own history

I did not shorten the 250ms of the page history. Even with a shorter interval, the unit of undo is still time.

Instead I added ProseMirror's undo as a small extension. This is simplified from the real code.

```diff
+const textUndo = Extension.create({
+  name: "textUndo",
+  addProseMirrorPlugins: () => [history()],
+  addKeyboardShortcuts() {
+    const run = (command) => () =>
+      command(this.editor.state, this.editor.view.dispatch);
+    return { "Mod-z": run(undo), "Mod-y": run(redo), "Shift-Mod-z": run(redo) };
+  },
+  onCreate() {
+    this.editor.view.dom.addEventListener("keydown", (event) => {
+      const key = event.code === "KeyZ" || event.code === "KeyY";
+      if ((event.ctrlKey || event.metaKey) && key) event.stopPropagation();
+    });
+  },
+});
```

The first half is the history inside the text, and `onCreate` at the end keeps the event from going up. With only the extension and not this part, the text editor and the page could each handle the same Ctrl+Z.

`stopPropagation` only stops the event from going up to parents. ProseMirror's handler on the same element still runs, so undo inside the text works and only the page's undo is left out.

I did not download a new package. I added Tiptap 3.35.2, which Puck already used, as a direct dependency pinned to the same version. With two copies, the extension might not match Puck's editor, so I also checked that only one copy was installed.

## Four failures in 20 runs became zero

| | Before | After |
| --- | --- | --- |
| Failures in 20 repeated runs | 4 | 0 |
| Ctrl+Z inside the text | Rolls back the page history | Undoes typing inside the text |
| Ctrl+Z with an element selected | Rolls back the page history | Same as before |

These are from running the Ctrl+Z test and a fast typing test five times each, on a heading and on text, in Linux Chromium. I also changed one thing in the test. ProseMirror undoes changes made within 500ms of each other as one group. When the test deleted the existing text and typed right away, the two became one group, so I raised the wait in the setup step from 150ms to 600ms.

Something did change in return. While editing text, Ctrl+Z can no longer undo changes to the whole page. To undo a section I moved a moment ago, I have to leave the text or press the undo button at the top. I accepted this because it is how ordinary text editors behave.

The first-screen bundle grew too. Together with an extension that stops Enter in headings, this made Tiptap load from the start, and the bundle went from 277.2KB to 368.9KB gzipped. It was within the 400KB limit I had set, so I left it.

What I have not checked yet is a real Korean input method on Windows. The results here come from a test that imitates composition, so whether a real input method behaves the same still needs its own check.
